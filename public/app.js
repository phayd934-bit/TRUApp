(function () {
  "use strict";

  // ── Element refs ──
  var screens = {
    welcome:      document.getElementById("screen-welcome"),
    notEligible:  document.getElementById("screen-not-eligible"),
    step1:        document.getElementById("step-1"),
    step2:        document.getElementById("step-2"),
    step3:        document.getElementById("step-3"),
    step4:        document.getElementById("step-4"),
    loading:      document.getElementById("screen-loading"),
    gatepass:     document.getElementById("screen-gatepass"),
  };

  var form          = document.getElementById("checkin-form");
  var trailerFields = document.getElementById("trailer-fields");
  var step2Error    = document.getElementById("step2-error");
  var progressBar   = document.getElementById("progress-bar");

  var vehicleType = "trailer";
  var stepOrder   = ["step1", "step2", "step3", "step4"];

  // ── Navigation ──
  function showScreen(key) {
    Object.values(screens).forEach(function (s) {
      s.classList.remove("active");
    });
    screens[key].classList.add("active");
    window.scrollTo({ top: 0, behavior: "smooth" });

    // Show/hide progress bar
    var stepIdx = stepOrder.indexOf(key);
    if (stepIdx >= 0) {
      progressBar.style.display = "block";
      updateProgress(stepIdx + 1);
    } else {
      progressBar.style.display = "none";
    }
  }

  function updateProgress(current) {
    var steps = document.querySelectorAll(".progress-step");
    steps.forEach(function (el) {
      var num = parseInt(el.getAttribute("data-step"), 10);
      el.classList.remove("active", "done");
      if (num === current) {
        el.classList.add("active");
      } else if (num < current) {
        el.classList.add("done");
      }
    });
  }

  function currentStepIndex() {
    for (var i = 0; i < stepOrder.length; i++) {
      if (screens[stepOrder[i]].classList.contains("active")) return i;
    }
    return -1;
  }

  // ── Validation ──
  function clearErrors() {
    var inputs = form.querySelectorAll("input.input-error");
    inputs.forEach(function (el) { el.classList.remove("input-error"); });
    step2Error.style.display = "none";
  }

  function validateStep(stepKey) {
    clearErrors();
    var valid = true;

    if (stepKey === "step1") {
      ["firstName", "lastName", "dlNumber"].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el.value.trim()) { el.classList.add("input-error"); valid = false; }
      });
    }

    if (stepKey === "step2") {
      var dot     = document.getElementById("usDotNumber").value.trim();
      var carrier = document.getElementById("carrierName").value.trim();
      var plate   = document.getElementById("tractorPlate");

      if (!dot && !carrier) {
        step2Error.style.display = "block";
        document.getElementById("usDotNumber").classList.add("input-error");
        document.getElementById("carrierName").classList.add("input-error");
        valid = false;
      }
      if (!plate.value.trim()) { plate.classList.add("input-error"); valid = false; }
    }

    if (stepKey === "step3" && vehicleType === "trailer") {
      ["trailerOwner", "trailerPlate"].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el.value.trim()) { el.classList.add("input-error"); valid = false; }
      });
    }

    if (stepKey === "step4") {
      var po = document.getElementById("poNumber");
      if (!po.value.trim()) { po.classList.add("input-error"); valid = false; }
    }

    return valid;
  }

  // ── Welcome screen buttons ──
  document.getElementById("btn-has-tru-yes").addEventListener("click", function () {
    showScreen("step1");
  });

  document.getElementById("btn-has-tru-no").addEventListener("click", function () {
    showScreen("notEligible");
  });

  document.getElementById("btn-not-eligible-back").addEventListener("click", function () {
    showScreen("welcome");
  });

  // ── Wizard Back / Next ──
  form.addEventListener("click", function (e) {
    var btn = e.target.closest("button[data-nav]");
    if (!btn) return;
    var nav = btn.getAttribute("data-nav");

    if (nav === "welcome") {
      showScreen("welcome");
      return;
    }

    var idx = currentStepIndex();

    if (nav === "prev" && idx > 0) {
      clearErrors();
      showScreen(stepOrder[idx - 1]);
    }

    if (nav === "next" && idx >= 0 && idx < stepOrder.length - 1) {
      if (validateStep(stepOrder[idx])) {
        showScreen(stepOrder[idx + 1]);
      }
    }
  });

  // ── Vehicle type toggle ──
  document.querySelectorAll(".toggle-btn[data-vehicle]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".toggle-btn[data-vehicle]").forEach(function (b) {
        b.classList.remove("active");
      });
      btn.classList.add("active");
      vehicleType = btn.getAttribute("data-vehicle");

      if (vehicleType === "trailer") {
        trailerFields.style.display = "block";
      } else {
        trailerFields.style.display = "none";
        document.getElementById("trailerOwner").value = "";
        document.getElementById("trailerPlate").value = "";
      }
    });
  });

  // ── Submit ──
  document.getElementById("btn-submit").addEventListener("click", function () {
    if (!validateStep("step4")) return;

    var payload = {
      firstName:      document.getElementById("firstName").value.trim(),
      lastName:       document.getElementById("lastName").value.trim(),
      driversLicense: document.getElementById("dlNumber").value.trim(),
      usDotNumber:    document.getElementById("usDotNumber").value.trim(),
      carrierName:    document.getElementById("carrierName").value.trim(),
      tractorPlate:   document.getElementById("tractorPlate").value.trim(),
      vehicleType:    vehicleType === "trailer" ? "Trailer" : "Box Truck",
      trailerOwner:   vehicleType === "trailer" ? document.getElementById("trailerOwner").value.trim() : "",
      trailerPlate:   vehicleType === "trailer" ? document.getElementById("trailerPlate").value.trim() : "",
      poNumber:       document.getElementById("poNumber").value.trim(),
    };

    showScreen("loading");

    fetch("/api/checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then(function (res) {
        if (!res.ok) throw new Error("Server error: " + res.status);
        return res.json();
      })
      .then(function (data) {
        renderGatePass(payload, data.confirmationId, data.timestamp);
      })
      .catch(function (err) {
        console.error("Check-in failed", err);
        var fallbackId = "TRU-" + Date.now().toString(36).toUpperCase();
        var fallbackTs = new Date().toLocaleString();
        renderGatePass(payload, fallbackId, fallbackTs);
      });
  });

  // ── Render gate pass ──
  function renderGatePass(data, confirmationId, timestamp) {
    document.getElementById("gp-confirmation-id").textContent = confirmationId;
    document.getElementById("gp-name").textContent = data.firstName + " " + data.lastName;
    document.getElementById("gp-dl").textContent = data.driversLicense;
    document.getElementById("gp-dot").textContent = data.usDotNumber || "N/A";
    document.getElementById("gp-carrier").textContent = data.carrierName || "N/A";
    document.getElementById("gp-tractor-plate").textContent = data.tractorPlate;
    document.getElementById("gp-vehicle-type").textContent = data.vehicleType;

    var trailerOwnerRow = document.getElementById("gp-row-trailer-owner");
    var trailerPlateRow = document.getElementById("gp-row-trailer-plate");

    if (data.vehicleType === "Trailer") {
      trailerOwnerRow.style.display = "";
      trailerPlateRow.style.display = "";
      document.getElementById("gp-trailer-owner").textContent = data.trailerOwner;
      document.getElementById("gp-trailer-plate").textContent = data.trailerPlate;
    } else {
      trailerOwnerRow.style.display = "none";
      trailerPlateRow.style.display = "none";
    }

    document.getElementById("gp-po").textContent = data.poNumber;
    document.getElementById("gp-timestamp").textContent = timestamp;

    showScreen("gatepass");
  }

  // ── Print ──
  document.getElementById("btn-print").addEventListener("click", function () {
    window.print();
  });

  // ── New Check-In ──
  document.getElementById("btn-new-checkin").addEventListener("click", function () {
    form.reset();
    clearErrors();
    vehicleType = "trailer";
    trailerFields.style.display = "block";
    document.querySelectorAll(".toggle-btn[data-vehicle]").forEach(function (b) {
      b.classList.remove("active");
    });
    document.querySelector('.toggle-btn[data-vehicle="trailer"]').classList.add("active");
    showScreen("welcome");
  });

})();
