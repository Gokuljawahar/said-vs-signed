"""Add SIMULATED background noise (other people talking + hiss) at 5 dB SNR. Needs numpy."""
import sys, glob, os, wave, numpy as np
d = sys.argv[1]; rng = np.random.default_rng(7); os.makedirs(d + "/noisy", exist_ok=True)
def rd(f):
    with wave.open(f) as w:
        assert w.getsampwidth() == 2 and w.getnchannels() == 1
        return w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float)
rms = lambda x: np.sqrt(np.mean(x ** 2))
F = sorted(glob.glob(d + "/ta*.wav")); A = {f: rd(f) for f in F}
for f in F:
    sr, x = A[f]; n = len(x)
    babble = sum(np.resize(np.roll(A[g][1][::-1], 20000), n) / rms(A[g][1]) for g in F if g != f)  # reversed: no real words added
    s = np.fft.rfft(rng.normal(size=n)); s[1:] /= np.sqrt(np.arange(1, len(s))); s[0] = 0; pink = np.fft.irfft(s, n)
    z = babble / rms(babble) + 0.7 * pink / rms(pink); z *= rms(x) / rms(z) / 10 ** (5 / 20)
    y = x + z; y *= min(1, 32000 / np.abs(y).max())
    with wave.open(f"{d}/noisy/{os.path.basename(f)}", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(y.astype(np.int16).tobytes())
    print(os.path.basename(f), sr, "SNR dB", round(20 * np.log10(rms(x) / rms(z)), 1))
