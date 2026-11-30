# 🔐 Q-Day Check

**Is your website ready for quantum computers? Check it in seconds, and see *why* it matters with Shor's algorithm running gate by gate on a quantum simulator in your browser.**

**▶ Live:** https://qday-check.vercel.app · **🎬 Demo (1:55):** https://youtu.be/kIyM-TaaMpU

![Check result](docs/screenshots/check.png)

## The problem

A large enough quantum computer running **Shor's algorithm** breaks RSA and elliptic-curve cryptography, which protect almost every HTTPS connection. Attackers don't need to wait for it: encrypted traffic **recorded today can be decrypted later** ("harvest now, decrypt later"). For data that must stay secret for years, like student records, medical records and finances, the clock is already running.

The fix for recorded traffic exists and ships in browsers today: **hybrid post-quantum key exchange**, `X25519MLKEM768` (ML-KEM-768, NIST FIPS 203, combined with classical X25519). Turning it on is often a configuration change. But schools, clinics and small organisations have no simple way to know whether their site uses it.

**In a scan of 40 well-known sites, only 20 of the 38 that answered negotiated post-quantum key exchange.** mit.edu, stanford.edu, nhs.uk, irs.gov and canada.ca were still on TLS 1.2, which cannot support it. → [docs/SCAN.md](docs/SCAN.md)

## What it does

| | |
|---|---|
| **1 · Check a site** | Type a domain. The server opens **one TLS connection** offering `X25519MLKEM768` first, and records the TLS version, the key exchange the site chose, the certificate key, trust and expiry, and the `Server` header. The browser grades it and gives the **one fix that matters most**, tailored to nginx, Apache, Caddy, Cloudflare or AWS. Check **a list of up to 15 sites** (every school in a district) with CSV export, print a **one-page report**, or share a link to the result. |
| **2 · Why it breaks** | A **gate-level state-vector simulator** (written from scratch, in TypeScript) runs Shor's algorithm on 15, 21, 33 or 35, up to 18 qubits and 262,144 complex amplitudes. You see the repeating powers, the circuit (H gates, controlled modular multiplications, inverse QFT), the interference peaks, and each measurement turned into a period with continued fractions, then into factors. |
| **3 · When it matters** | **Mosca's inequality**: if *how long data must stay secret* plus *how long switching takes* exceeds *years until a quantum computer*, data sent today is already exposed. Sliders, presets and a timeline show exactly which years are at risk. |

| | |
|---|---|
| ![Shor circuit](docs/screenshots/shor-circuit.png) | ![Measurements](docs/screenshots/shor-measure.png) |
| ![Check a list](docs/screenshots/bulk.png) | ![Timeline](docs/screenshots/timeline.png) |

### Grades

| Grade | Meaning |
|---|---|
| **A+** | Post-quantum key exchange **and** a post-quantum certificate (rare) |
| **A** | TLS 1.3 + hybrid ML-KEM: traffic recorded today stays private |
| **B** | TLS 1.3, classical key exchange: safe today, recorded traffic exposed on Q-Day. Usually a one-line fix |
| **D** | TLS 1.2 only: post-quantum key exchange is impossible until TLS 1.3 is on |
| **F** | Expired or untrusted certificate, or TLS below 1.2 |
| **?** | The checker's own runtime couldn't offer ML-KEM, so it can't tell (never shown as a fail) |

Certificates are reported but don't lower the grade. A classical certificate can be forged *after* Q-Day, but it can't unlock past traffic, and browsers don't accept post-quantum certificates yet.

## How the simulator works

`src/quantum/statevector.ts` keeps all 2ⁿ amplitudes as two `Float64Array`s and applies each gate exactly:
- **H, X, controlled phase, swap**
- **Controlled permutation:** multiplication by *a^(2^j)* mod *N* is a permutation of the work register, so it's unitary, and the simulator checks the permutation is a bijection.
- **QFT / inverse QFT** built from H and controlled-phase gates. A test checks the QFT against a direct discrete Fourier transform.

`src/quantum/shor.ts` uses *t = 2n* counting qubits and *n* work qubits, applies the controlled multiplications and the inverse QFT, takes the counting register's distribution, samples measurements, and runs the classical post-processing. Bad readings are explained, not hidden: y = 0, an odd period, or *a^(r/2) ≡ −1*.

For scale: factoring RSA-2048 is estimated to need a fault-tolerant machine with under a million noisy qubits running for under a week ([Gidney 2025](https://arxiv.org/abs/2505.15917)). Today's largest machines have around a thousand physical qubits.

## Safety of the checker

- Domain names only. IPs, `localhost`, `.local` and similar names are refused.
- DNS is resolved once; any private, loopback, link-local or carrier-NAT address is refused. The connection goes to the vetted address (with SNI), so there's no second lookup to rebind.
- Port 443 only, an 8-second timeout, one HEAD request (to read `Server`), and a rate limit. Nothing is stored or logged.

## Tests

`npm test` runs **27 tests**:
- simulator gates; QFT vs DFT; iQFT ∘ QFT = identity
- Shor: exact peaks for 15, every demo number factors correctly, failure explanations
- **cross-check:** the gate-by-gate simulation matches the closed-form Shor distribution to 10⁻⁹ (N = 21, 33, 35)
- list parsing and CSV export
- grading rules on recorded probe results
- URL parsing and the Mosca maths

The probe has also been checked against real sites, including self-signed and expired-certificate test hosts (badssl.com), which both grade F.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173 (the dev server also serves /api/check)
npm test
node --experimental-strip-types scripts/scan.ts   # re-run the 40-site scan
```

Deploy: Vercel (static site + one Node function, `api/check.ts`, Node 24 for ML-KEM support in OpenSSL).

## Limits (honest)

- **One vantage point.** Sites can serve different TLS settings by region or client, and the grade reflects what our probe got.
- **Key exchange, not everything.** It doesn't check email, VPNs, stored data or software signing, which also need post-quantum plans.
- **The simulator is small on purpose.** 18 perfect qubits on a laptop; real attacks need error-corrected hardware that doesn't exist yet.
- **Fix steps are guidance.** Server builds differ; always re-run the check after changing settings.

## Built with

TypeScript · Vite · Node `tls` (OpenSSL 3.5+ hybrid ML-KEM groups) · Vercel · no runtime dependencies.
Built with Claude Code (Anthropic) as a coding assistant.

MIT licence.
