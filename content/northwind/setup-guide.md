# Northwind Hosting — Getting Started Guide

This guide walks you through setting up your first website on Northwind Hosting, from creating your account to going live.

## Step 1: Create your account

1. Go to northwind-hosting.example and choose a plan.
2. Choose monthly or yearly billing. Yearly billing saves 20%.
3. Choose your data center: Frankfurt, Amsterdam or Virginia.
4. Enter your details and payment information, then click "Create account".

You will receive a welcome email with a link to your dashboard within a few minutes.

## Step 2: Connect your domain

You can register a new domain with us or use a domain you already own.

### If you registered your domain with Northwind

There is nothing to do. Your domain is connected automatically.

### If your domain is registered elsewhere

Log in to the company where you registered your domain and change its nameservers to:

- ns1.northwind-hosting.example
- ns2.northwind-hosting.example

Nameserver changes can take up to 24 hours to work everywhere, but usually take less than 2 hours.

If you prefer to keep your current nameservers, you can instead create an A record that points your domain to your server's IP address. You can find the IP address in your dashboard under Website, then Overview.

## Step 3: Install WordPress (optional)

1. In your dashboard, open your website and click "Install WordPress".
2. Choose an admin username and a strong password.
3. Click "Install". Installation takes about one minute.

You can then log in to WordPress at yourdomain.com/wp-admin.

If you are not using WordPress, upload your website files with the File Manager in your dashboard or with any SFTP client. Upload them to the public_html folder.

## Step 4: Turn on SSL

SSL is installed automatically on every domain within 15 minutes after the domain is connected. To make sure every visitor uses the secure version of your site, go to Website, then Security, and turn on "Force HTTPS".

## Step 5: Create email accounts

1. Go to Email, then click "Create mailbox".
2. Enter the address (for example, hello@yourdomain.com) and a password.
3. Open webmail from the dashboard, or set up your email app with these settings:
   - Incoming server (IMAP): mail.northwind-hosting.example, port 993, SSL
   - Outgoing server (SMTP): mail.northwind-hosting.example, port 465, SSL
   - Username: your full email address

## Step 6: Test with the staging environment (Business and Pro)

Business and Pro plans include a staging environment. Click "Create staging site" to make a private copy of your website. Test plugin updates or design changes there, then click "Push to live" when you are happy with them.

## Troubleshooting

### My website shows "Site not found"

Your domain is probably not connected yet. Check your nameservers or A record and wait up to 24 hours for the change to spread.

### I see a security warning in my browser

Your SSL certificate may still be installing. Wait 15 minutes after connecting your domain. If the warning stays, contact support.

### I forgot my dashboard password

Click "Forgot password" on the login page. We will email you a reset link that is valid for 1 hour.
