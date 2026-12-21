(() => {
  const form = document.getElementById("career-form");
  const position = document.getElementById("position");
  const statusBox = document.getElementById("form-status");
  const submitButton = form.querySelector('button[type="submit"]');
  const frame = document.getElementById("submission-frame");
  const config = window.TII_CAREERS_CONFIG || {};
  let pendingSubmission = false;
  let submissionTimer = null;

  window.addEventListener("message", event => {
    if (!event.data || event.data.type !== "tii-careers-result") return;
    if (submissionTimer) clearTimeout(submissionTimer);
    const result = event.data.data || {};
    if (result.ok) {
      showStatus("Application received successfully. Your reference number is " + result.applicationId + ". A confirmation email will be sent to your registered email address.", "success");
      form.reset();
    } else {
      showStatus(result.message || "We could not process your application. Please try again or contact admin@tiiedu.com.", "error");
    }
    pendingSubmission = false;
    submitButton.disabled = false;
    submitButton.querySelector("span").textContent = "Submit application";
  });

  document.querySelectorAll(".apply-role").forEach(button => {
    button.addEventListener("click", () => {
      position.value = button.dataset.role;
      document.getElementById("application").scrollIntoView({behavior:"smooth"});
      position.focus({preventScroll:true});
    });
  });

  const showStatus = (message, type) => {
    statusBox.textContent = message;
    statusBox.className = "form-status " + type;
    statusBox.hidden = false;
    statusBox.scrollIntoView({behavior:"smooth",block:"center"});
  };

  const fileToData = file => new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({
      name:file.name,
      mimeType:file.type || "application/octet-stream",
      data:String(reader.result).split(",")[1]
    });
    reader.onerror = () => reject(new Error("A selected file could not be read."));
    reader.readAsDataURL(file);
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    if (!config.submissionUrl) {
      showStatus("The application form is being configured and is not accepting submissions yet. Please check back shortly.", "error");
      return;
    }
    if (pendingSubmission) return;

    const resume = document.getElementById("resume").files[0];
    const supporting = Array.from(document.getElementById("documents").files);
    if (!resume) return;
    const allFiles = [resume, ...supporting];
    if (resume.size > 3*1024*1024 || supporting.some(file => file.size > 3*1024*1024) || supporting.length > 3) {
      showStatus("Please use a CV and supporting files no larger than 3 MB each, with up to three supporting files.", "error");
      return;
    }

    pendingSubmission = true;
    submitButton.disabled = true;
    submitButton.querySelector("span").textContent = "Preparing application…";
    try {
      const data = Object.fromEntries(new FormData(form).entries());
      data.skills = Array.from(form.querySelectorAll('input[name="skills"]:checked')).map(el => el.value);
      data.consent = form.elements.consent.checked;
      data.files = await Promise.all(allFiles.map(fileToData));
      data.submissionToken = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
      const payload = document.createElement("form");
      payload.method = "POST";
      payload.action = config.submissionUrl;
      payload.target = frame.name;
      payload.style.display = "none";
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = "payload";
      input.value = JSON.stringify(data);
      payload.appendChild(input);
      document.body.appendChild(payload);
      submitButton.querySelector("span").textContent = "Submitting…";
      payload.submit();
      payload.remove();
      showStatus("Submitting your application securely. Please keep this page open…", "success");
      submissionTimer = setTimeout(() => {
        if (!pendingSubmission) return;
        showStatus("We have not received a confirmation from the submission service yet. Please do not submit repeatedly. Check your email shortly or contact admin@tiiedu.com with your name.", "error");
        pendingSubmission = false;
        submitButton.disabled = false;
        submitButton.querySelector("span").textContent = "Submit application";
      }, 60000);
    } catch (error) {
      if (submissionTimer) clearTimeout(submissionTimer);
      showStatus(error.message || "We could not prepare your application. Please try again.", "error");
      pendingSubmission = false;
      submitButton.disabled = false;
      submitButton.querySelector("span").textContent = "Submit application";
    }
  });
})();