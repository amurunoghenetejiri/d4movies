# Oracle Cloud movie upload server (VM)

Your VM: `ubuntu@147.224.179.220`

## 1) On the server (SSH)

```bash
ssh -i $HOME/oracle.key ubuntu@147.224.179.220
sudo apt update && sudo apt install -y nginx
sudo mkdir -p /var/www/d4movies/movies
sudo chown -R ubuntu:ubuntu /var/www/d4movies
```

## 2) Upload API + nginx

Run a small upload API on the VM that accepts `POST /upload` (multipart `file`, `userId`, `path`) and saves under `/var/www/d4movies/movies/`.

Nginx:
- `/upload` → upload API
- `/files/` → static files from `/var/www/d4movies/movies/`

Open ports 80/443 in Oracle security list.

## 3) App env (Lovable / Vercel)

```
VITE_ORACLE_UPLOAD_URL=http://147.224.179.220/upload
VITE_ORACLE_PUBLIC_BASE=http://147.224.179.220/files
```

Prefer a domain + HTTPS in production.

## 4) Supabase Google OAuth

1. Supabase → Authentication → Providers → Google → Enable
2. Google Cloud Console → OAuth 2.0 Web client
3. Authorized redirect URIs:
   - `https://YOUR_PROJECT.supabase.co/auth/v1/callback`
   - `https://YOUR_APP_DOMAIN/auth/callback`
