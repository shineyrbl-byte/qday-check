# 🔐 Q-Day Check

**Is your website ready for quantum computers? Check it in five seconds, and see *why* it matters with Shor's algorithm running on a quantum simulator in your browser.**

A large enough quantum computer running Shor's algorithm breaks RSA and elliptic-curve cryptography, which protect almost
every HTTPS connection today. Attackers don't have to wait: traffic recorded now can be decrypted later
(**"harvest now, decrypt later"**). The fix for that, post-quantum key exchange (**ML-KEM**, NIST FIPS 203), already ships in
browsers and big CDNs. But a school, clinic or small charity has no idea whether its own site uses it.

Q-Day Check:
1. **Checks any website's encryption:** TLS version, key exchange (is it post-quantum `X25519MLKEM768`?), certificate key, expiry. It gives a grade and the one fix that matters most.
2. **Shows why RSA breaks:** a gate-level quantum simulator in the browser runs Shor's algorithm and factors 15, 21 or 35, with the circuit, amplitudes, measurements and the classical maths after.
3. **Asks how long your data must stay secret** (Mosca's inequality), so the risk is concrete.

_Work in progress._
