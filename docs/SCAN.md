# Post-quantum readiness scan (2026-11-29)

One TLS handshake per site from a single location, offering `X25519MLKEM768` first (same probe as the app). A site can serve different configurations to different locations, so treat this as a snapshot.

**20 of 38 reachable sites (53%) negotiated post-quantum key exchange.**

| Group | Post-quantum | Sites |
|---|---|---|
| Big tech & CDNs | 5 / 8 | google.com (A), cloudflare.com (A), microsoft.com (A), apple.com (A), amazon.com (B), github.com (B), wikipedia.org (B), mozilla.org (A) |
| Universities | 4 / 7 | mit.edu (D), stanford.edu (D), ox.ac.uk (A), cam.ac.uk (A), bits-pilani.ac.in (B), nus.edu.sg (A), utoronto.ca (A) |
| Health | 4 / 8 | who.int (A), nhs.uk (D), mayoclinic.org (D), cdc.gov (A), clevelandclinic.org (A), aiims.edu (D), webmd.com (D), medlineplus.gov (A) |
| Government | 3 / 8 | gov.uk (A), usa.gov (B), india.gov.in (B), canada.ca (D), europa.eu (B), australia.gov.au (A), nist.gov (A), irs.gov (D) |
| Banks & payments | 4 / 7 | chase.com (B), barclays.co.uk (A), sbi.co.in (B), hdfcbank.com (A), paypal.com (A), stripe.com (B), visa.com (A) |

| Site | Grade | TLS | Key exchange | Certificate key |
|---|---|---|---|---|
| google.com | A | TLSv1.3 | X25519MLKEM768 | ec prime256v1 |
| cloudflare.com | A | TLSv1.3 | X25519MLKEM768 | ec prime256v1 |
| microsoft.com | A | TLSv1.3 | X25519MLKEM768 | rsa-2048 |
| apple.com | A | TLSv1.3 | X25519MLKEM768 | ec prime256v1 |
| amazon.com | B | TLSv1.3 | X25519 | rsa-2048 |
| github.com | B | TLSv1.3 | X25519 | ec prime256v1 |
| wikipedia.org | B | TLSv1.3 | X25519 | ec prime256v1 |
| mozilla.org | A | TLSv1.3 | X25519MLKEM768 | rsa-2048 |
| mit.edu | D | TLSv1.2 | X25519 | rsa-2048 |
| stanford.edu | D | TLSv1.2 |  | rsa-2048 |
| ox.ac.uk | A | TLSv1.3 | X25519MLKEM768 | ec prime256v1 |
| cam.ac.uk | A | TLSv1.3 | X25519MLKEM768 | rsa-2048 |
| iitb.ac.in | – |  | Couldn't open a secure connection to iitb.ac.in. |  |
| bits-pilani.ac.in | B | TLSv1.3 | X25519 | ec prime256v1 |
| nus.edu.sg | A | TLSv1.3 | X25519MLKEM768 | rsa-2048 |
| utoronto.ca | A | TLSv1.3 | X25519MLKEM768 | rsa-2048 |
| who.int | A | TLSv1.3 | X25519MLKEM768 | ec prime256v1 |
| nhs.uk | D | TLSv1.2 | prime256v1 | rsa-2048 |
| mayoclinic.org | D | TLSv1.2 | prime256v1 | rsa-2048 |
| cdc.gov | A | TLSv1.3 | X25519MLKEM768 | ec prime256v1 |
| clevelandclinic.org | A | TLSv1.3 | X25519MLKEM768 | ec prime256v1 |
| aiims.edu | D | TLSv1.2 | prime256v1 | rsa-2048 |
| webmd.com | D | TLSv1.2 | prime256v1 | rsa-2048 |
| medlineplus.gov | A | TLSv1.3 | X25519MLKEM768 | rsa-2048 |
| gov.uk | A | TLSv1.3 | X25519MLKEM768 | rsa-2048 |
| usa.gov | B | TLSv1.3 | X25519 | rsa-4096 |
| india.gov.in | B | TLSv1.3 | prime256v1 | ec prime256v1 |
| canada.ca | D | TLSv1.2 | prime256v1 | rsa-2048 |
| europa.eu | B | TLSv1.3 | prime256v1 | rsa-2048 |
| australia.gov.au | A | TLSv1.3 | X25519MLKEM768 | rsa-2048 |
| nist.gov | A | TLSv1.3 | X25519MLKEM768 | ec prime256v1 |
| irs.gov | D | TLSv1.2 | secp384r1 | rsa-4096 |
| chase.com | B | TLSv1.3 | prime256v1 | rsa-2048 |
| hsbc.com | – |  | hsbc.com didn't answer on port 443 in time. |  |
| barclays.co.uk | A | TLSv1.3 | X25519MLKEM768 | rsa-2048 |
| sbi.co.in | B | TLSv1.3 | X25519 | rsa-2048 |
| hdfcbank.com | A | TLSv1.3 | X25519MLKEM768 | rsa-2048 |
| paypal.com | A | TLSv1.3 | X25519MLKEM768 | rsa-2048 |
| stripe.com | B | TLSv1.3 | X25519 | ec prime256v1 |
| visa.com | A | TLSv1.3 | X25519MLKEM768 | ec prime256v1 |
