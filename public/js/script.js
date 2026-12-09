// Example starter JavaScript for disabling form submissions if there are invalid fields
(() => {
  'use strict'

  // Fetch all the forms we want to apply custom Bootstrap validation styles to
  const forms = document.querySelectorAll('.needs-validation')

  // Loop over them and prevent submission
  Array.from(forms).forEach(form => {
    form.addEventListener('submit', event => {
      if (!form.checkValidity()) {
        event.preventDefault()
        event.stopPropagation()
      }

      form.classList.add('was-validated')
    }, false)
  })
})()


document.querySelectorAll(".toggle-password-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("data-target");
        const input = document.getElementById(targetId);
        const icon = btn.querySelector("i");
        if (!input) return;

        const isPassword = input.type === "password";
        input.type = isPassword ? "text" : "password";
        btn.setAttribute("aria-label", isPassword ? "Hide password" : "Show password");
        btn.setAttribute("aria-pressed", String(isPassword));
        if (icon) {
            icon.classList.toggle("fa-eye", !isPassword);
            icon.classList.toggle("fa-eye-slash", isPassword);
        }
    });
});

document.querySelectorAll(".oauth-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
        const provider = btn.getAttribute("data-provider");
        const notice = document.getElementById("oauthNotice");
        if (notice && provider) {
            notice.textContent = `${provider} sign-in will be available soon.`;
            notice.classList.remove("d-none");
        }
    });
});

const resendBtn = document.getElementById("resendOtpBtn");
if (resendBtn) {
    let remaining = parseInt(resendBtn.getAttribute("data-cooldown") || "0", 10);
    if (remaining > 0) {
        const timer = setInterval(() => {
            remaining--;
            if (remaining <= 0) {
                clearInterval(timer);
                resendBtn.disabled = false;
                resendBtn.textContent = "Resend OTP";
            } else {
                const span = document.getElementById("otpCountdown");
                if (span) span.textContent = remaining;
            }
        }, 1000);
    }
}
