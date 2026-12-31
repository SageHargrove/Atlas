# Your own server

A free Oracle Cloud server is enough. Atlas needs about 150 MB of memory and one port,
so it can share a server with something else. Any Ubuntu machine works the same way.

## 1. Open the ports

Oracle has two firewalls, and both need this.

- In the Oracle console: your subnet, Security List, add ingress rules for TCP 80 and
  443 from `0.0.0.0/0`.
- On the server:

```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

## 2. Get the app

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs git
git clone https://github.com/SageHargrove/Atlas.git /home/ubuntu/cache-app
cd /home/ubuntu/cache-app
npm install
npm run build
mkdir -p /home/ubuntu/cache-data
```

If the build is killed on a 1 GB server, add swap first:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 3. Settings

```bash
cp .env.example .env
nano .env
```

- `SESSION_SECRET`: long and random. It also locks the bank keys, so keep it the same.
- `INVITE_CODE`: what somebody needs to make an account, the first one included.
- `RP_ID` and `RP_ORIGIN`: the address people open. Passkeys only work on that exact one.
- `DATA_DIR=/home/ubuntu/cache-data`: outside the app, so an update never touches it.

The server reads this file when it starts, so restart it after a change.

## 4. Keep it running

```bash
sudo tee /etc/systemd/system/cache.service << 'UNIT'
[Unit]
Description=Atlas
After=network.target

[Service]
WorkingDirectory=/home/ubuntu/cache-app
ExecStart=/usr/bin/npm start
Restart=always
User=ubuntu
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl enable --now cache
```

## 5. HTTPS

You need a name for the server. A free [DuckDNS](https://www.duckdns.org) one works.
Pick it before you add passkeys: they belong to the name and stop working if it changes.

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install caddy
echo 'yourname.duckdns.org {
    reverse_proxy localhost:3001
}' | sudo tee /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Caddy gets the certificate by itself. Another app on the same server gets its own name
and block in that file, and its own port.

## 6. Your account

Open the address and make the first account. Then, in Settings:

1. Add a passkey on your computer and another on your phone.
2. Make recovery codes and keep them somewhere that isn't this server.
3. Turn off password sign-in.

## 7. Connect things

All optional.

- **Bank:** make a setup token at [SimpleFIN Bridge](https://beta-bridge.simplefin.org)
  ($15 a year) and paste it in Settings. It is read-only. Or import a CSV from your
  bank's website.
- **Private GitHub repos:** `sudo bash github-token.sh`
- **Updates by themselves:** `sudo bash auto-update.sh install`

## 8. Backups

Everything is in `DATA_DIR`. This keeps a week of locked copies:

```bash
printf 'A-LONG-PASSPHRASE' | sudo tee /root/.atlas-backup-pass >/dev/null
sudo chmod 600 /root/.atlas-backup-pass
sudo crontab -e
```

Add this line:

```
0 3 * * * tar czf - -C /home/ubuntu cache-data | openssl enc -aes-256-cbc -pbkdf2 -pass file:/root/.atlas-backup-pass -out /home/ubuntu/atlas-backup-$(date +\%u).tar.gz.enc
```

Keep the passphrase and a copy of one backup somewhere else. To open one:

```bash
openssl enc -d -aes-256-cbc -pbkdf2 -pass file:/root/.atlas-backup-pass -in atlas-backup-1.tar.gz.enc | tar xzf - -C /some/folder
```

## 9. Lock the server

Sign in with a key, and check that a second window can still get in before you close
the first.

```bash
sudo sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
sudo sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config
sudo systemctl restart ssh
sudo apt-get update && sudo apt-get -y upgrade
sudo apt-get install -y fail2ban unattended-upgrades
```

## When something is wrong

```bash
sudo systemctl status cache
sudo journalctl -u cache -n 50
```

Passkeys that fail right away usually mean `RP_ID` or `RP_ORIGIN` doesn't match the address.
