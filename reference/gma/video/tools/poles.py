"""Reads GMA's pole icons: +1 when a pole icon is tilted (pressed), 0 when upright.
Templates come from frame t=1.0 s: left icon upright, right icon tilted."""
import sys, csv, cv2, numpy as np
video, out = sys.argv[1], sys.argv[2]
cap = cv2.VideoCapture(video); fps = cap.get(cv2.CAP_PROP_FPS)
W = int(cap.get(3)); H = int(cap.get(4))
ry = (int(H * .56), int(H * .74)); rl = (int(W * .04), int(W * .14)); rr = (int(W * .86), int(W * .96))
cap.set(cv2.CAP_PROP_POS_MSEC, 1000); ok, f = cap.read()
g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY).astype(np.float32)
def edges(img): 
    gx = cv2.Sobel(img, cv2.CV_32F, 1, 0); gy = cv2.Sobel(img, cv2.CV_32F, 0, 1); return cv2.magnitude(gx, gy)
def crop_icon(img, xr):
    roi = img[ry[0]:ry[1], xr[0]:xr[1]]; return roi[10:-10, 10:-10]
upL = edges(crop_icon(g, rl)); tiltR = edges(crop_icon(g, rr))
upR = cv2.flip(upL, 1); tiltL = cv2.flip(tiltR, 1)
cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
rows = []; i = 0
while True:
    ok, f = cap.read()
    if not ok: break
    e = edges(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY).astype(np.float32))
    row = {'t': i / fps}
    for name, xr, up, tilt in (('L', rl, upL, tiltL), ('R', rr, upR, tiltR)):
        roi = e[ry[0]:ry[1], xr[0]:xr[1]]
        su = cv2.matchTemplate(roi, up, cv2.TM_CCOEFF_NORMED).max()
        st = cv2.matchTemplate(roi, tilt, cv2.TM_CCOEFF_NORMED).max()
        row['up' + name] = round(float(su), 3); row['tilt' + name] = round(float(st), 3)
        row['press' + name] = 1 if st > su else 0
    rows.append(row); i += 1
with open(out, 'w', newline='') as fh:
    w = csv.DictWriter(fh, list(rows[0].keys())); w.writeheader(); w.writerows(rows)
