"""Make 3 SIMULATED phone photos of page 2 of sample 1. These are not real photos.
Needs: pymupdf numpy opencv-python-headless"""
import sys, numpy as np, cv2, pymupdf
src, out = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(7)
W, H = 3024, 4032  # 12 MP portrait
pix = pymupdf.open(src)[1].get_pixmap(dpi=300)
page = cv2.cvtColor(np.frombuffer(pix.samples, np.uint8).reshape(pix.h, pix.w, pix.n)[:, :, :3], cv2.COLOR_RGB2BGR)
h, w = page.shape[:2]
g = cv2.resize(rng.normal(0, 1, (H // 8, W // 60)).astype(np.float32), (W, H))
table = np.clip(np.array([70, 100, 135], np.float32) + g[..., None] * 9, 0, 255)
Y, X = np.mgrid[0:H, 0:W].astype(np.float32); X /= W; Y /= H
def shoot(name, corners, light, blur, noise, q):
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), np.float32(corners))
    img = cv2.warpPerspective(page, M, (W, H), flags=cv2.INTER_AREA).astype(np.float32)
    mask = cv2.warpPerspective(np.ones((h, w), np.float32), M, (W, H))[..., None]
    img = (img * 0.95 * mask + table * (1 - mask)) * light[..., None]
    if blur: img = cv2.GaussianBlur(img, (0, 0), blur)
    img += rng.normal(0, noise, img.shape)
    cv2.imwrite(f"{out}/{name}.jpg", np.clip(img, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q])
shoot("good", [[250, 190], [2830, 270], [2745, 3900], [165, 3815]], 1.0 - 0.18 * X - 0.10 * Y, 0.8, 3, 90)
shoot("angled", [[800, 560], [2420, 380], [2960, 3560], [90, 3900]], 1.0 - 0.25 * Y, 2.0, 4, 85)
shadow = 1 - 0.5 / (1 + np.exp(-(X + 0.5 * Y - 0.75) * 25))
shoot("dim", [[260, 230], [2800, 200], [2820, 3840], [210, 3860]], 0.34 * shadow, 1.4, 9, 80)
