# BillCraft — invoicing portal

React + Express + SQLite. Needs Node.js 22.13 or newer.

## Run on your PC
    npm install
    cp .env.example .env      # fill ADMIN_EMAIL and ADMIN_PASSWORD
    npm run build
    npm start                 # http://localhost:4000

There is no public sign-up. The admin adds team members in Settings -> Users & roles.
Reset the admin password: change `.env`, then `npm run set-admin`.

## Scheduled invoices and email
Open a draft invoice and choose **Schedule send**. For real email fill the SMTP values in `.env` and restart.

## First deployment (Ubuntu VPS with Nginx)
Private repository? First create a key on the server (`ssh-keygen -t ed25519`), add `~/.ssh/id_ed25519.pub`
under the repository's Settings -> Deploy keys, and clone `git@github.com:Shivamvats6/invoicebill-jiyalal.git`.
DNS: an A record for the domain must point to the server.

    ssh root@SERVER_IP
    git clone https://github.com/Shivamvats6/invoicebill-jiyalal.git /var/www/invoicebill-jiyalal
    bash /var/www/invoicebill-jiyalal/deploy/setup.sh
    certbot --nginx -d accounts.jiyalalsuraksha.com --redirect

### Copy the data from your PC (optional)
Stop the app on your PC first. From the project folder on the PC:

    scp -r data root@SERVER_IP:/root/billcraft-data

On the server:

    systemctl stop billcraft
    rm -f /var/lib/billcraft/billcraft.db*
    cp /root/billcraft-data/billcraft.db* /var/lib/billcraft/
    chown -R billcraft:billcraft /var/lib/billcraft
    cd /var/www/invoicebill-jiyalal && runuser -u billcraft -- /opt/billcraft-node/bin/node --env-file=.env scripts/set-admin.js --only
    systemctl start billcraft

`--only` removes all other logins that came with the copied database. Business data is kept.

## Updates
    bash /var/www/invoicebill-jiyalal/deploy/update.sh

## Auto deploy with GitHub Actions
Every push builds the app. To also deploy, add in the repository settings -> Secrets and variables -> Actions:

- secret `SSH_HOST`: server IP
- secret `SSH_KEY`: private key whose public key is in `/root/.ssh/authorized_keys`
- secret `SSH_KNOWN_HOSTS`: output of `ssh-keyscan SERVER_IP`
- variable `DEPLOY_ENABLED`: `true`

## Backups
Nightly copy in `/var/lib/billcraft/backups` (last 14). Copy them off the server now and then.

## Features
Dashboard, customers + statements, items, quotes, invoices, recurring invoices, delivery challans,
payments, credit notes (apply/refund), expenses (receipts, mileage, bill to customer), projects and
timer/timesheets, reports with CSV, GST (CGST/SGST/IGST), 3 invoice templates, print/PDF, UPI QR,
customer portal (view, accept/decline quotes, feedback), share links, email, WhatsApp, admin/staff users,
GST calculator, captcha login,
dark mode, mobile layout.

## Not included yet
Online payment gateways and auto-charge (needs Razorpay/Stripe keys), automatic reminder emails,
multiple languages and currencies, e-signature, e-invoice/IRN,
third-party integrations, native mobile apps.
