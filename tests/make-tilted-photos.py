"""SIMULATED phone photos for the angled-photo fix, made with a pinhole camera model. Not real photos.
Written before the fix was run; do not change them to make a test pass."""
import sys, os, numpy as np, cv2, pymupdf
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(11); W, H = 3024, 4032
Y, X = np.mgrid[0:H, 0:W].astype(np.float32); X /= W; Y /= H
def load(pdf, n):
    p = pymupdf.open(pdf)[n].get_pixmap(dpi=300)
    return cv2.cvtColor(np.frombuffer(p.samples, np.uint8).reshape(p.h, p.w, p.n)[:, :, :3], cv2.COLOR_RGB2BGR)
def corners(yaw, pitch, roll, shift=(0, 0)):
    a, b, c = np.radians([yaw, pitch, roll])
    Ry = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
    Rx = np.array([[1, 0, 0], [0, np.cos(b), -np.sin(b)], [0, np.sin(b), np.cos(b)]])
    Rz = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    P = np.array([[-105, -148.5, 0], [105, -148.5, 0], [105, 148.5, 0], [-105, 148.5, 0]]) @ (Rz @ Rx @ Ry).T
    q = P[:, :2] / (P[:, 2:] + 420)
    lo, hi = q.min(0), q.max(0); s = min(W * .92 / (hi - lo)[0], H * .92 / (hi - lo)[1])
    return np.float32((q - (lo + hi) / 2) * s + [W / 2 + shift[0] * W, H / 2 + shift[1] * H])
def shoot(name, page, c, light, blur=1.5, noise=4, q=85):
    h, w = page.shape[:2]; M = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), c)
    g = cv2.resize(rng.normal(0, 1, (H // 8, W // 60)).astype(np.float32), (W, H))
    table = np.clip(np.array([70, 100, 135], np.float32) + g[..., None] * 9, 0, 255)
    m = cv2.warpPerspective(np.ones((h, w), np.float32), M, (W, H))[..., None]
    img = (cv2.warpPerspective(page, M, (W, H), flags=cv2.INTER_AREA) * .95 * m + table * (1 - m)) * light[..., None]
    img = cv2.GaussianBlur(img, (0, 0), blur) + rng.normal(0, noise, img.shape)
    cv2.imwrite(f"{out}/{name}.jpg", np.clip(img, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q])
s1 = load("samples/sample-1-four-differ.pdf", 1); l2 = load("tests/layouts/layout-2.pdf", 0)
shoot("tilt-left", s1, corners(-32, 4, 5), 1 - .25 * X)
shoot("tilt-right", s1, corners(32, -4, -6), .75 + .25 * X)
shoot("tilt-up", s1, corners(5, 35, 4), 1 - .25 * Y)
shoot("tilt-down", s1, corners(-5, -35, -5), .75 + .25 * Y)
shoot("rotated", s1, corners(8, 8, 84), 1 - .2 * X)
shoot("corner-cut", s1, corners(6, 6, 7, (.13, -.09)), 1 - .15 * Y)
shoot("layout2-good", l2, corners(3, 3, 2), 1 - .15 * X, .8, 3, 90)
shoot("layout2-tilted", l2, corners(26, 24, 7), 1 - .25 * Y)
