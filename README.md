# TII | TinkKrea Careers Portal

Official recruitment and careers portal for the Tinkering Institute for Innovation (TII) | TinkKrea.

## Project structure

- `index.html` — careers landing page and application form
- `styles.css` — responsive TII-branded styling
- `app.js` — client-side form validation and file submission
- `config.js` — public configuration; add the deployed Apps Script URL here
- `backend/apps-script.gs` — Google Apps Script backend template

## Applicant data and privacy

The website is a static front end. Applications and uploaded documents are intended to be stored in a private Google Sheet and private Google Drive folder owned by the organisation's Google account. Applicant records and documents must never be committed to this repository.

## Google backend setup

Use the Google account you selected for TII records.

1. Create a Google Sheet named **TII Careers Applications**.
2. Create a private Google Drive folder named **TII Careers Applicant Documents**. Restrict access to authorised recruitment personnel.
3. In the Sheet, open **Extensions → Apps Script**.
4. Copy `backend/apps-script.gs` into the Apps Script editor as `Code.gs`.
5. In Apps Script **Project Settings → Script Properties**, add:
   - `SPREADSHEET_ID` — the long ID from the Google Sheet URL
   - `UPLOAD_FOLDER_ID` — the Drive folder ID from the folder URL
   - `RECRUITMENT_EMAIL` — optional; defaults to `admin@tiiedu.com`
6. Save, select `setup` in the function dropdown and run it once. Review and grant the requested Google permissions.
7. Select **Deploy → New deployment → Web app**. Set **Execute as: Me** and access to **Anyone** so applicants can submit without signing into Google. Deploy and copy the URL ending in `/exec`.
8. In `config.js`, set `submissionUrl` to that URL and commit the change.
9. Test using dummy applicant data. Verify the Sheet row, private Drive files and email notifications before announcing the form.

The Apps Script deployment runs under the Google account that owns/deploys it. Email notifications currently use Google Apps Script Mail service, not Outlook. Sending from Outlook would require a separately configured Microsoft integration.

## Publish with GitHub Pages

Open repository **Settings → Pages**, select **Deploy from a branch**, choose `main` and `/(root)`, then save. GitHub will display the published URL after deployment. A custom domain such as `careers.tiiedu.com` can be connected later through Pages settings and DNS.

## Before going live

- Confirm the organisation's privacy notice, data-retention period and recruitment contact details.
- Restrict Sheet and Drive access to authorised recruitment personnel. Do not make applicant files public.
- The public Apps Script endpoint is not identity-authenticated. Add suitable abuse protection and monitoring before promoting the form widely.
- For long-term organisational continuity, consider an organisation-controlled Google account rather than a personal account.
- Do not collect sensitive identity or financial documents at the application stage.

The portal foundation is in place, but applications are **not live** until the Google backend is deployed and its URL is added to `config.js`.
