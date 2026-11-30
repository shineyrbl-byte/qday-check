# Q-Day Check: project write-up (Devpost format)

> **Not submitted to any hackathon.** This is a portfolio project, written up in the HackOut! 2027 Devpost format for reference.
> It was built in November 2026, so it is **not eligible** for HackOut! 2027, which only accepts projects created 1–31 January 2027
> by teams of 2–4 high school students.

**Project title:** Q-Day Check

**Tagline:** Is your website ready for quantum computers? Check it in seconds, and watch Shor's algorithm break RSA on a quantum simulator in your browser.

**Category:** Quantum

**Working demo:** https://qday-check.vercel.app
**Source code:** https://github.com/shineyrbl-byte/qday-check
**Demo video (1:55):** https://youtu.be/kIyM-TaaMpU
**Screenshots:** `docs/screenshots/` (check result, Shor circuit, measurements, list check, timeline, mobile)

---

## The problem, and who it affects

A large enough quantum computer running **Shor's algorithm** will break RSA and elliptic-curve cryptography, which protect almost every HTTPS connection today. Attackers don't have to wait for that machine: encrypted traffic **recorded today can be decrypted later** ("harvest now, decrypt later"). Data that has to stay secret for years is already exposed, such as student records, medical records and finances.

The fix for recorded traffic already exists and ships in browsers: **hybrid post-quantum key exchange**, `X25519MLKEM768` (ML-KEM-768, standardised by NIST as FIPS 203, combined with classical X25519). Turning it on is often a single configuration change. Big companies have migration teams. A **school IT volunteer, a small clinic or a charity** has no simple way to find out whether their own website uses it, what to change, or why it matters.

We measured the gap. In a scan of 40 well-known sites, **only 20 of the 38 that answered negotiated post-quantum key exchange**. mit.edu, stanford.edu, nhs.uk, irs.gov and canada.ca were still on TLS 1.2, which cannot support it at all.

## How the solution works

1. **Check a site.** Type a domain. A server function opens **one TLS connection** to it, offering `X25519MLKEM768` first, and records:
   - the TLS version and the key exchange the site actually chose;
   - the certificate key, trust and expiry;
   - the `Server` header.

   The browser turns this into a grade (A+ to F) with plain-language reasons, and gives **the one fix that matters most**, tailored to nginx, Apache, Caddy, Cloudflare or AWS. You can check **a list of up to 15 sites** with CSV export, print a **one-page report** for a principal or clinic manager, or share a link to the result.
2. **Why it breaks.** A **gate-level quantum simulator, written from scratch**, runs Shor's algorithm in the browser on 15, 21, 33 or 35, using up to 18 qubits and 262,144 complex amplitudes. You see:
   - the repeating powers that hide the period;
   - the circuit: H gates, controlled modular multiplications and the inverse quantum Fourier transform;
   - the interference peaks;
   - each measurement turned into a period with continued fractions, and then into the factors.

   Then it puts the scale in perspective: under a million noisy qubits for RSA-2048 (Gidney 2025), against around a thousand in today's largest machines.
3. **When it matters.** **Mosca's inequality** says that if *how long your data must stay secret* plus *how long switching takes* is more than *the years until a quantum computer*, data you send today is already at risk. Sliders, presets (student records, medical records…) and a timeline show which years are exposed.

The grading is honest about what it can't know. If the checker's own runtime can't offer ML-KEM, the result is "?" rather than a fail. Certificates are reported but don't lower the grade, because a classical certificate can only be forged *after* Q-Day and browsers don't accept post-quantum certificates yet.

## How we built it

- **Front end:** Vite + TypeScript, with no runtime dependencies. It's a static site on Vercel.
- **Checker:** a Vercel Node 24 function (`api/check.ts`) using Node's `tls` module, whose OpenSSL supports the hybrid ML-KEM groups:
  - `getEphemeralKeyInfo()` reports the negotiated group;
  - `getPeerX509Certificate()` reports the certificate key.

  **Safety:**
  - domain names only;
  - DNS is resolved once, and private, loopback or link-local addresses are refused;
  - it connects to the vetted address with SNI, so the lookup can't be swapped for an internal address;
  - port 443 only, an 8-second timeout, one HEAD request and a rate limit;
  - nothing is stored.
- **Grading:** pure functions (`src/check/grade.ts`), tested on recorded probe results.
- **Quantum simulator:** `src/quantum/statevector.ts` keeps all 2ⁿ amplitudes in `Float64Array`s and applies H, X, controlled-phase, swap and controlled-permutation gates, plus the QFT and inverse QFT. `src/quantum/shor.ts` builds the period-finding circuit and does the classical post-processing.
- **Testing:** 27 automated tests, including:
  - the QFT checked against a direct Fourier transform;
  - the **gate-by-gate simulation checked against the closed-form Shor distribution to 10⁻⁹**;
  - every demo number factoring correctly;
  - grading rules, list parsing and CSV export, and the Mosca maths.

  We also checked the live probe against real sites and against self-signed and expired-certificate test hosts.
- **Scan:** `scripts/scan.ts` runs the same probe on 40 sites across tech, universities, health, government and banks (`docs/SCAN.md`).

## Challenges we ran into

- **Detecting post-quantum key exchange from a server.** Not every Node/OpenSSL build knows the ML-KEM groups. We test at startup whether the runtime can offer them, and if it can't, results say "?" instead of wrongly failing a site. We confirmed that Vercel's Node 24 runtime negotiates `X25519MLKEM768` with Cloudflare.
- **Keeping a public "connect to any site" tool safe.** It mustn't become a way to probe private networks, so it resolves DNS once, refuses private addresses, and connects to the exact address it checked.
- **Making the simulator trustworthy.** A simulator that only "looks right" proves nothing. We tested the QFT against a direct Fourier transform and the whole run against the mathematical formula for Shor's output distribution.
- **Explaining failure honestly.** Real Shor runs often fail: a reading of 0, an odd period, or a^(r/2) ≡ −1. The demo shows those readings and explains them instead of hiding them.
- **Not overstating the threat.** We cite published estimates (Gidney 2025, the Global Risk Institute survey) and let users choose their own "years until Q-Day" rather than presenting one date as fact.

## What we learned

- Post-quantum protection for traffic is already deployable today. The gap is awareness and configuration, not technology.
- Simulating n qubits means tracking 2ⁿ numbers, which shows clearly why quantum computers are powerful and why simulation stops scaling.
- Clear grades and one concrete fix help non-experts more than a long list of findings.

## What's next

- **Real user testing** with school and clinic IT staff, then improve the wording and fixes based on what they say.
- Check **email servers** (STARTTLS) and VPN endpoints, which also need post-quantum plans.
- **Scheduled monitoring** for a list of sites, with an alert when a grade changes.
- Re-run the scan from several regions and publish the results regularly.

---

## Team members

N/A (not submitted). HackOut! requires 2–4 high school students, each on Devpost and on the BranchOut! registration form.

## Credits

- **Standards and research:**
  - NIST FIPS 203 (ML-KEM)
  - Gidney, *How to factor 2048 bit RSA integers with less than a million noisy qubits* (2025), https://arxiv.org/abs/2505.15917
  - Global Risk Institute, *Quantum Threat Timeline Report 2025*
  - Mosca's inequality (M. Mosca)
  - P. Shor (1994)
- **Libraries and tools:** TypeScript, Vite, Node.js `tls` (OpenSSL), Vercel hosting. No runtime dependencies. Test hosts from badssl.com.
- **Video:** screen recordings of the live site; narration is a synthesized voice (macOS text-to-speech).

## AI tools used, and what for

- **Claude Code (Anthropic):** coding assistant for the simulator, Shor implementation, checker, grading, UI, tests, scan script, README, this write-up and the demo video pipeline.
