"""Run python3 check_header.py header.json on a Connector Studio export."""
import json
import sys
from decimal import Decimal as D

def check(record):
    keys = ['pins', 'rows', 'pitch_mm', 'pin_width_mm']
    if set(record) != set(keys):
        raise ValueError('Expected exactly four header parameters')
    pins, rows, pitch, width = [D(str(record[k])) for k in keys]
    if not (2 <= pins <= 32 and pins == int(pins) and rows in (1, 2) and pins % rows == 0):
        raise ValueError('Invalid layout')
    if not (1 <= pitch <= 4 and D('0.30') <= width <= D('1.20') and
            all(n == round(n, 2) for n in (pitch, width))):
        raise ValueError('Dimensions outside supported range')
    web = pitch - width - D('0.10')
    if web < D('0.40'):
        raise ValueError('Insufficient material between holes')
    return dict(columns=int(pins/rows), web_mm=float(web),
                length_mm=float((pins/rows-1)*pitch+3), depth_mm=float((rows-1)*pitch+3))

if __name__ == '__main__':
    with open(sys.argv[1]) as source:
        print(json.dumps(check(json.load(source, parse_float=D)), indent=2))
