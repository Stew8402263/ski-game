"""Measure ground flow at the skier, camera rotation and pole-icon tilt from a gameplay video.
Usage: track.py video.mp4 out.csv skierX skierY [poles]
skierX/Y are fractions of the frame where the camera keeps the skier."""
import sys, csv, math
import cv2, numpy as np

video, out, fx, fy = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
poles = len(sys.argv) > 5 and sys.argv[5] == 'poles'
cap = cv2.VideoCapture(video)
fps = cap.get(cv2.CAP_PROP_FPS)
W = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)); H = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
P = np.array([fx * W, fy * H])

# Where to look for ground features: a box around the skier, minus the skier and the HUD.
mask = np.zeros((H, W), np.uint8)
x0, x1 = int(W * 0.22), int(W * 0.78); y0, y1 = int(H * 0.35), int(H * 0.97)
mask[y0:y1, x0:x1] = 255
r = int(0.06 * W)
mask[int(P[1]) - r:int(P[1]) + r, int(P[0]) - r:int(P[0]) + r] = 0

def pole_angle(gray, x0, x1):
    roi = gray[int(H * 0.56):int(H * 0.74), x0:x1]
    m = (roi > 235).astype(np.uint8)
    if m.sum() < 30: return float('nan')
    M = cv2.moments(m, True)
    mu20, mu02, mu11 = M['mu20'] / M['m00'], M['mu02'] / M['m00'], M['mu11'] / M['m00']
    ang = 0.5 * math.degrees(math.atan2(2 * mu11, mu20 - mu02))  # axis angle from x axis
    return 90 - abs(ang)  # 0 = upright, bigger = tilted

prev = None
rows = []
i = 0
while True:
    ok, frame = cap.read()
    if not ok: break
    g = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    row = {'t': i / fps, 'dx': '', 'dy': '', 'rot': '', 'scale': '', 'n': 0}
    if poles:
        row['poleL'] = pole_angle(g, int(W * 0.04), int(W * 0.14))
        row['poleR'] = pole_angle(g, int(W * 0.86), int(W * 0.96))
    if prev is not None:
        pts = cv2.goodFeaturesToTrack(prev, 400, 0.005, 7, mask=mask)
        if pts is not None and len(pts) > 12:
            nxt, st, _ = cv2.calcOpticalFlowPyrLK(prev, g, pts, None, winSize=(21, 21), maxLevel=3)
            good = st.ravel() == 1
            a, b = pts[good].reshape(-1, 2), nxt[good].reshape(-1, 2)
            if len(a) > 12:
                A, inl = cv2.estimateAffinePartial2D(a, b, method=cv2.RANSAC, ransacReprojThreshold=1.5)
                if A is not None:
                    Pn = A[:, :2] @ P + A[:, 2]
                    d = Pn - P
                    row.update(dx=d[0], dy=d[1], rot=math.degrees(math.atan2(A[1, 0], A[0, 0])),
                               scale=math.hypot(A[0, 0], A[1, 0]), n=int(inl.sum()))
    rows.append(row)
    prev = g
    i += 1
keys = list(rows[0].keys())
with open(out, 'w', newline='') as f:
    w = csv.DictWriter(f, keys); w.writeheader(); w.writerows(rows)
print('frames', i, 'fps', fps, 'size', W, H)
