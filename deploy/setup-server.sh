#!/usr/bin/env bash
# =====================================================================
#  Laptop MDM — serverga bir buyruqda o'rnatish (Ubuntu 22.04 / 24.04)
#
#  Foydalanish (serverda, laptop-mdm.zip bilan bir papkada):
#     bash setup-server.sh mdm.sizningsayt.uz 'BoshAdminParoli'
#
#  Domen bo'lmasa (faqat sinov uchun, HTTPS'siz):
#     bash setup-server.sh - 'BoshAdminParoli'
#
#  Qayta ishga tushirsa bo'ladi: yangi versiya zip'ini qo'yib, xuddi shu buyruq
#  kodni yangilaydi. .env, baza va zaxiralar saqlanib qoladi.
# =====================================================================
set -euo pipefail

DOMAIN="${1:-}"
ADMIN_PASS="${2:-}"
APP_DIR="/opt/laptop-mdm"
ZIP="${ZIP:-$(dirname "$0")/laptop-mdm.zip}"
RUN_USER="$(id -un)"

say()  { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31mXATO: %s\033[0m\n' "$*" >&2; exit 1; }

[ -n "$DOMAIN" ] || fail "Domen berilmagan. Masalan: bash setup-server.sh mdm.sizningsayt.uz 'Parol'   (domensiz: '-')"
[ "$RUN_USER" != "root" ] || fail "root bilan emas, oddiy foydalanuvchi (masalan ubuntu) bilan ishga tushiring — sudo o'zi so'raladi."
[ -f "$ZIP" ] || fail "laptop-mdm.zip topilmadi: $ZIP (skript bilan bir papkaga qo'ying)"
if [ ! -f "$APP_DIR/server/.env" ] && [ ${#ADMIN_PASS} -lt 8 ]; then
  fail "Bosh admin paroli kamida 8 belgi bo'lsin: bash setup-server.sh $DOMAIN 'KuchliParol2026'"
fi

# ---------- 1. Tizim paketlari ----------
say "1/7 Tizim paketlari"
sudo apt-get update -y
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y curl unzip ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https ufw

# ---------- 2. Node.js 24 ----------
say "2/7 Node.js"
NODE_MAJOR=0
command -v node >/dev/null && NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
node -e '
  const [a,b]=process.versions.node.split(".").map(Number);
  if (a<22 || (a===22 && b<13)) { console.error("Node "+process.versions.node+" eski, 22.13+ kerak"); process.exit(1); }
  console.log("Node.js " + process.versions.node);'
command -v pm2 >/dev/null || sudo npm install -g pm2

# ---------- 3. Kod ----------
say "3/7 Kod: $APP_DIR"
TMP="$(mktemp -d)"
unzip -q "$ZIP" -d "$TMP"
SRC="$TMP/laptop-mdm"
[ -d "$SRC/server" ] || fail "Arxiv ichida laptop-mdm/server yo'q"
sudo mkdir -p "$APP_DIR"
sudo chown -R "$RUN_USER":"$RUN_USER" "$APP_DIR"
mkdir -p "$APP_DIR/server"
# .env, data/ (baza, zaxiralar), updates/ va node_modules ga tegmaymiz
for item in "$SRC"/server/* "$SRC"/server/.env.example; do
  name="$(basename "$item")"
  case "$name" in data|updates|node_modules|.env) continue ;; esac
  rm -rf "$APP_DIR/server/$name"
  cp -r "$item" "$APP_DIR/server/"
done
cp -r "$SRC/README.md" "$APP_DIR/" 2>/dev/null || true
rm -rf "$TMP"

cd "$APP_DIR/server"
npm install --no-audit --no-fund
npm run build

# ---------- 4. .env ----------
say "4/7 Sozlamalar (.env)"
if [ -f .env ]; then
  echo ".env bor — o'zgartirilmadi"
else
  ADMIN_PASS="$ADMIN_PASS" node -e '
    const { randomBytes, scryptSync } = require("crypto");
    const fs = require("fs");
    const salt = randomBytes(16).toString("hex");
    const hash = "scrypt$" + salt + "$" + scryptSync(process.env.ADMIN_PASS, salt, 64).toString("hex");
    let env = fs.readFileSync(".env.example", "utf8")
      .replace(/^ADMIN_PASSWORD_HASH=.*$/m, "ADMIN_PASSWORD_HASH=" + hash)
      .replace(/^JWT_SECRET=.*$/m, "JWT_SECRET=" + randomBytes(32).toString("hex"))
      .replace(/^PORT=.*$/m, "PORT=3000");
    fs.writeFileSync(".env", env, { mode: 0o600 });
    console.log(".env yaratildi (bosh admin logini: admin)");'
fi
mkdir -p data updates

# ---------- 5. Ishga tushirish (pm2) ----------
say "5/7 Server ishga tushirilmoqda (pm2)"
if pm2 describe mdm >/dev/null 2>&1; then
  pm2 restart mdm --update-env
else
  pm2 start npm --name mdm --cwd "$APP_DIR/server" -- start
fi
pm2 save
sudo env PATH="$PATH" "$(command -v pm2)" startup systemd -u "$RUN_USER" --hp "$HOME" >/dev/null
sleep 4
curl -fsS -o /dev/null http://127.0.0.1:3000/ || { pm2 logs mdm --lines 40 --nostream; fail "Server javob bermayapti (yuqoridagi logga qarang)"; }
echo "Server ishlayapti: http://127.0.0.1:3000"

# ---------- 6. Caddy (HTTPS) ----------
say "6/7 Caddy (HTTPS)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y caddy
fi
if [ "$DOMAIN" = "-" ]; then
  SITE=":80"
  URL="http://$(curl -fsS -4 https://ifconfig.me 2>/dev/null || hostname -I | awk '{print $1}')"
else
  SITE="$DOMAIN"
  URL="https://$DOMAIN"
fi
sudo tee /etc/caddy/Caddyfile >/dev/null <<EOF
$SITE {
	encode gzip
	reverse_proxy 127.0.0.1:3000
}
EOF
sudo systemctl enable caddy >/dev/null 2>&1 || true
sudo systemctl reload caddy || sudo systemctl restart caddy

# ---------- 7. Xavfsizlik devori ----------
say "7/7 Xavfsizlik devori (faqat SSH, 80, 443)"
sudo ufw allow OpenSSH >/dev/null
sudo ufw allow 80/tcp >/dev/null
sudo ufw allow 443/tcp >/dev/null
sudo ufw --force enable >/dev/null
sudo ufw status | sed 's/^/   /'

printf '\n\033[1;32mTAYYOR!\033[0m\n'
echo "  Panel:        $URL"
echo "  Bosh admin:   admin  (parol — siz bergan)"
echo "  Baza:         $APP_DIR/server/data/mdm.sqlite  (kunlik zaxira: data/backups)"
echo "  Loglar:       pm2 logs mdm"
if [ "$DOMAIN" != "-" ]; then
  echo
  echo "  HTTPS sertifikati 1-2 daqiqada olinadi. Ochilmasa: domen DNS'i shu server IP'siga"
  echo "  yo'naltirilganini va bulut panelida (AWS/Lightsail firewall) 80 va 443 portlar ochiqligini tekshiring."
fi
