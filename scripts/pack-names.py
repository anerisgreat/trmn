#!/usr/bin/env python3
"""Pack the UCI "Gender by Name" table into names-data.js.  usage: pack-names.py name_gender_dataset.csv names-data.js
Source: https://archive.ics.uci.edu/dataset/591/gender+by+name (CC BY 4.0). A name counts as male or female when
at least 60% of its bearers are; the others are left out and get a coin toss. Names with under 10 bearers are dropped."""
import csv, sys
n = {}
for r in csv.DictReader(open(sys.argv[1], encoding='utf-8-sig')):
    k = r['Name'].strip().upper()
    if k and all('A' <= c <= 'Z' or c in "-'" for c in k): n.setdefault(k, {'M': 0, 'F': 0})[r['Gender']] += int(r['Count'])
def pack(sex):   # each name: a lower-case letter for how much it shares with the one before (a = 0), then the rest
    out, last = [], ''
    for k in sorted(k for k, v in n.items() if sum(v.values()) >= 10 and v[sex] / sum(v.values()) >= .6):
        i = 0
        while i < min(len(k), len(last), 25) and k[i] == last[i]: i += 1
        out.append(chr(97 + i) + k[i:]); last = k
    return ''.join(out), len(out)
f, m = pack('F'), pack('M')
open(sys.argv[2], 'w').write('// Made by scripts/pack-names.py from "Gender by Name", UCI Machine Learning Repository, CC BY 4.0. Do not edit;\n// corrections go into names.js. Changing this file can change people of a running season.\n'
    f"export const FEMALE = '{f[0].replace(chr(39), chr(92)+chr(39))}';\nexport const MALE = '{m[0].replace(chr(39), chr(92)+chr(39))}';\n")
print(f[1], 'female', m[1], 'male')
