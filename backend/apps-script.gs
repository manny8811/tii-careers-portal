/**
 * TII | TinkKrea Careers Portal — Google Apps Script backend
 *
 * Setup:
 * 1. Create a Google Sheet and a private Drive folder using your Google account.
 * 2. Open Extensions > Apps Script from the Sheet.
 * 3. Paste this file into Code.gs.
 * 4. Run setup() once and authorise access.
 * 5. Deploy as a Web app: Execute as Me; Who has access: Anyone.
 * 6. Copy the /exec URL into config.js (submissionUrl).
 *
 * IMPORTANT: Restrict access to the Sheet and Drive folder to authorised
 * recruitment personnel. Never put credentials or private keys in GitHub.
 */

const HEADERS = [
  "Application ID","Submitted At","Full Name","Email","Mobile","WhatsApp",
  "Address","Position","Employment Type","Joining Date","Expected Pay",
  "Willing to Travel","Highest Qualification","Specialisation",
  "Experience Level","Most Recent Employer","Experience Summary","Skills",
  "Motivation","Portfolio","Resume URL","Supporting Documents","Status"
];

function setup() {
  const props = PropertiesService.getScriptProperties();
  const spreadsheetId = props.getProperty("SPREADSHEET_ID");
  const folderId = props.getProperty("UPLOAD_FOLDER_ID");
  if (!spreadsheetId || !folderId) {
    throw new Error("Set SPREADSHEET_ID and UPLOAD_FOLDER_ID in Project Settings > Script Properties first.");
  }
  const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName("Applications")
    || SpreadsheetApp.openById(spreadsheetId).insertSheet("Applications");
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1,1,1,HEADERS.length).setFontWeight("bold");
  }
  DriveApp.getFolderById(folderId).getName(); // Verify folder access.
  return "Setup complete";
}

function doPost(e) {
  try {
    const raw = e && e.parameter && e.parameter.payload;
    if (!raw) throw new Error("Application payload missing.");
    const data = JSON.parse(raw);
    validate_(data);

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const props = PropertiesService.getScriptProperties();
      const spreadsheet = SpreadsheetApp.openById(requiredProperty_("SPREADSHEET_ID"));
      const sheet = spreadsheet.getSheetByName("Applications");
      if (!sheet) throw new Error("Applications sheet not found. Run setup() first.");

      // A short-lived token cache reduces accidental duplicate submissions.
      const token = String(data.submissionToken || "");
      const cache = CacheService.getScriptCache();
      if (token && cache.get("submitted_" + token)) {
        return html_({ok:true, message:"This application has already been received."});
      }

      const folder = DriveApp.getFolderById(requiredProperty_("UPLOAD_FOLDER_ID"));
      const applicationId = "TII-" + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyyMMdd") + "-" + Utilities.getUuid().slice(0,8).toUpperCase();
      const applicantFolder = folder.createFolder(applicationId);
      applicantFolder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);

      const uploaded = [];
      (data.files || []).forEach((file, index) => {
        const bytes = Utilities.base64Decode(file.data);
        const blob = Utilities.newBlob(bytes, file.mimeType, safeName_(file.name));
        const created = applicantFolder.createFile(blob);
        created.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
        uploaded.push({name:file.name, url:created.getUrl()});
      });

      const resumeUrl = uploaded[0] ? uploaded[0].url : "";
      const supportingUrls = uploaded.slice(1).map(f => f.name + ": " + f.url).join("\n");
      const row = [
        applicationId, new Date(), clean_(data.fullName), clean_(data.email),
        clean_(data.phone), clean_(data.whatsapp), clean_(data.address),
        clean_(data.position), clean_(data.employmentType), clean_(data.joiningDate),
        clean_(data.expectedPay), clean_(data.travel), clean_(data.qualification),
        clean_(data.specialisation), clean_(data.experienceLevel), clean_(data.employer),
        clean_(data.experience), (data.skills || []).map(clean_).join(", "),
        clean_(data.motivation), clean_(data.portfolio), resumeUrl, supportingUrls, "Received"
      ];
      sheet.appendRow(row);
      if (token) cache.put("submitted_" + token, "1", 21600);

      // Email delivery is best-effort: a mail-service issue must not turn a
      // successfully stored application into a misleading submission failure.
      try { sendApplicantConfirmation_(data, applicationId); }
      catch (mailError) { console.error("Applicant acknowledgement failed: " + mailError); }
      try { sendRecruitmentNotice_(data, applicationId, uploaded); }
      catch (mailError) { console.error("Recruitment notification failed: " + mailError); }
      return html_({ok:true, applicationId:applicationId, message:"Application received."});
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    console.error(err);
    return html_({ok:false, message:"We could not process your application. Please contact admin@tiiedu.com."});
  }
}

function validate_(d) {
  ["fullName","email","phone","address","position","employmentType","travel","qualification","experienceLevel","motivation"].forEach(k => {
    if (!String(d[k] || "").trim()) throw new Error("Required field missing: " + k);
  });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) throw new Error("Invalid email address.");
  if (!d.consent) throw new Error("Applicant consent is required.");
  if (!Array.isArray(d.files) || !d.files.length || d.files.length > 4) throw new Error("Please attach a CV and no more than three supporting files.");
  d.files.forEach((f, i) => {
    if (!f.data || Utilities.base64Decode(f.data).length > 3*1024*1024) throw new Error("File size exceeds the 3 MB limit.");
    const allowed = i === 0 ? ["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document"] : ["application/pdf","image/jpeg","image/png"];
    if (allowed.indexOf(f.mimeType) === -1) throw new Error("Unsupported file type.");
  });
}

function sendApplicantConfirmation_(d, id) {
  MailApp.sendEmail({
    to:d.email,
    subject:"Application received | TII – TinkKrea (" + id + ")",
    body:"Dear " + clean_(d.fullName) + ",\n\nThank you for applying to TII | TinkKrea. We have received your application for " + clean_(d.position) + ".\n\nYour application reference is: " + id + "\n\nOur team will review your application and contact you if your profile matches an opportunity. Submission does not guarantee selection or employment.\n\nRegards,\nRecruitment Team\nTinkering Institute for Innovation | TinkKrea\nwww.tiiedu.com"
  });
}

function sendRecruitmentNotice_(d, id, files) {
  const recipient = PropertiesService.getScriptProperties().getProperty("RECRUITMENT_EMAIL") || "admin@tiiedu.com";
  MailApp.sendEmail({
    to:recipient,
    subject:"New career application: " + clean_(d.position) + " – " + id,
    body:"A new application has been received.\n\nReference: " + id + "\nName: " + clean_(d.fullName) + "\nEmail: " + clean_(d.email) + "\nPhone: " + clean_(d.phone) + "\nPosition: " + clean_(d.position) + "\nExperience: " + clean_(d.experienceLevel) + "\nSkills: " + (d.skills || []).join(", ") + "\n\nUploaded files:\n" + files.map(f => f.name + " — " + f.url).join("\n") + "\n\nReview the Applications sheet in the connected Google Sheet."
  });
}

function requiredProperty_(key) {
  const value = PropertiesService.getScriptProperties().getProperty(key);
  if (!value) throw new Error("Missing Script Property: " + key);
  return value;
}
function clean_(value) {
  const text = String(value == null ? "" : value).trim();
  return text.length > 5000 ? text.slice(0,5000) : text;
}
function safeName_(name) {
  return String(name || "upload").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0,120);
}
function html_(result) {
  const safe = JSON.stringify(result).replace(/</g,"\\u003c");
  return HtmlService.createHtmlOutput("<!doctype html><html><body><script>window.parent.postMessage({type:'tii-careers-result',data:" + safe + "}, '*');</script>Submission processed. You may close this window.</body></html>");
}