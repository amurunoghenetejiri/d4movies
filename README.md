# D4 Movies — Stream & Watch

**Repository:** D4 Movies web app  
**Purpose:** Browse and stream movies in a clean, mobile-friendly player experience.

---

## What this project is

D4 Movies is a movie discovery and playback website. Users can:

- Search and browse titles  
- Open a movie page with details  
- **Watch / stream** in the site player  
- Use account features where login is enabled (may be limited / under construction depending on release)

Playback integrates **YouTube**-based sources where applicable.

> This README does **not** document third-party scraper brands or unofficial APIs. Only the product behaviour of D4 Movies is described.

---

## How to watch

1. Open the site.  
2. Search or pick a movie from the catalogue.  
3. Open the title → use the player to stream.  
4. If login is required for a feature, use the account flow provided on the site.

---

## Accounts

Authentication may use email or social login depending on deployment configuration (e.g. Supabase Auth).  
If login is temporarily disabled, the UI may show an under-construction state.

---

## Deploy

- Configure environment variables for the database/auth project.  
- Deploy the web build to your host (e.g. Vercel).
