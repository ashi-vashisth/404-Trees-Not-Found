"""Field prototype for a pilot-operated drone with a Raspberry Pi companion camera."""
import argparse
import base64
from io import BytesIO
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

import cv2
import httpx
import numpy as np
from PIL import Image, ImageOps


def analyze_frame(data, preview=False):
    """Measure visible green pixels and framing quality on the first oriented frame."""
    with Image.open(BytesIO(data)) as image:
        if image.width * image.height > 32_000_000:
            raise ValueError("Use an image of 32 megapixels or less.")
        image.thumbnail((800, 800))
        rgb = np.array(ImageOps.exif_transpose(image).convert("RGB"))

    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    # OpenCV hue is 0–179. Reject grey and very dark pixels.
    green = cv2.inRange(hsv, (35, 45, 35), (85, 255, 255))
    result = {
        "greenPct": round(100 * cv2.countNonZero(green) / gray.size, 1),
        "brightness": round(float(gray.mean()), 1),
        "edgeVariance": round(float(cv2.Laplacian(gray, cv2.CV_32F).var()), 1),
    }
    if preview:
        # Keep green pixels in colour; desaturate the rest of the frame.
        background = cv2.cvtColor(gray, cv2.COLOR_GRAY2RGB)
        overlay = np.where(green[:, :, None] > 0, rgb, background)
        ok, jpg = cv2.imencode(".jpg", cv2.cvtColor(overlay, cv2.COLOR_RGB2BGR))
        if not ok:
            raise ValueError("Could not generate a frame preview.")
        result["preview"] = "data:image/jpeg;base64," + base64.b64encode(jpg).decode()
    return result


def check_tree(api, photo):
    with photo.open("rb") as image:
        response = httpx.post(
            f"{api.rstrip('/')}/tree/health",
            files={"photo": (photo.name, image, "image/jpeg")},
            timeout=45,
        )
    response.raise_for_status()
    return response.json()


def inspect(args):
    with TemporaryDirectory() as folder:
        photo = args.photo
        if photo is None:
            photo = Path(folder) / "canopy.jpg"
            subprocess.run(["rpicam-still", "--nopreview", "--timeout", "1000",
                            "--width", "1600", "--height", "1200",
                            "--output", str(photo)], check=True)
        metrics = analyze_frame(photo.read_bytes())
        print(f"OpenCV | green pixels {metrics['greenPct']}% | "
              f"brightness {metrics['brightness']}/255 | edge variance {metrics['edgeVariance']}")
        result = check_tree(args.api, photo)
        print(f"{args.tree} | {result['verdict']} | {result['advice']}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api", required=True, help="Reachable RootMap backend URL")
    parser.add_argument("--tree", required=True, help="Registered ID of the tree in frame")
    parser.add_argument("--photo", type=Path, help="Use an existing JPEG for a bench test")
    inspect(parser.parse_args())
