# Browser-tests (Playwright)

Kræver Python + Playwright og en Chrome. Start bridgen først (`node bridge/bridge.js`), så:

```
python3 tests/e2e/multitouch.py   # 3 fingre, fade ud, relativ fader
python3 tests/e2e/loop.py         # gestus-loop optag/afspil
python3 tests/e2e/midi.py         # MIDI-learn
python3 tests/e2e/net2.py         # Art-Net/sACN ud + pult ind (lytter på UDP 6454/5568)
python3 tests/e2e/remote.py       # tablet → PC relay + sikkerhed ved afbrydelse
python3 tests/e2e/fxsheet.py      # kontaktark af alle effekter → /tmp/fxsheet.png
```

Chrome-stien er sat til `/usr/bin/google-chrome` – ret den i filerne efter behov.
