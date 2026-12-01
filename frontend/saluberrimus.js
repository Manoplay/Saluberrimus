document.addEventListener("DOMContentLoaded", function () {
  const form = document.getElementById("inputModel");
  const medicineInput = document.getElementById("medicine");
  const regionInput = document.getElementById("region");
  const regionOptions = document.getElementById("regionOptions");
  const regionStatus = document.getElementById("regionStatus");
  const searchButton = document.getElementById("searchButton");
  const result = document.getElementById("result");
  const resultContent = document.getElementById("resultContent");
  const priceDialog = document.getElementById("priceDialog");
  const nonExemptCost = document.getElementById("dialogNonExemptCost");
  const exemptCost = document.getElementById("dialogExemptCost");
  const regionalBaseCost = document.getElementById("dialogRegionalBaseCost");
  const medicinePriceDifference = document.getElementById(
    "dialogMedicinePriceDifference"
  );
  const referencePrice = document.getElementById("dialogReferencePrice");
  const publicPrice = document.getElementById("dialogPublicPrice");
  const apiBaseUrl =
    document.documentElement.dataset.apiBaseUrl || "http://localhost:3000";
  let validRegions = [];
  let regionsLoaded = false;
  let isSearching = false;

  form.addEventListener("submit", async function (event) {
    event.preventDefault();

    const medicine = medicineInput.value.trim();
    const region = findRegion(regionInput.value);
    if (!region) {
      updateSearchAvailability();
      regionInput.reportValidity();
      return;
    }

    const url = new URL("/farmaci", apiBaseUrl);
    url.searchParams.set("nome", medicine);
    url.searchParams.set("regione", region);

    isSearching = true;
    updateSearchAvailability();
    result.classList.remove("d-none");
    resultContent.replaceChildren(createMessage("Ricerca in corso..."));

    try {
      const response = await fetch(url);
      const payload = await response.json();

      if (!response.ok) {
        const detail = Array.isArray(payload?.message)
          ? payload.message.join(", ")
          : payload?.message;
        throw new Error(detail || "Errore durante la ricerca dei farmaci.");
      }

      if (!payload?.regione || !Array.isArray(payload.farmaci)) {
        throw new Error("Il server ha restituito una risposta non valida.");
      }

      renderResults(payload, medicine, region);
    } catch (error) {
      resultContent.replaceChildren(
        createMessage(
          `Impossibile completare la ricerca: ${error.message}`,
          "text-danger"
        )
      );
    } finally {
      isSearching = false;
      updateSearchAvailability();
    }
  });

  medicineInput.addEventListener("input", updateSearchAvailability);
  regionInput.addEventListener("input", updateSearchAvailability);
  regionInput.addEventListener("change", function () {
    const region = findRegion(regionInput.value);
    if (region) {
      regionInput.value = region;
    }
    updateSearchAvailability();
  });

  loadRegions();

  async function loadRegions() {
    try {
      const response = await fetch(new URL("/regioni", apiBaseUrl));
      const payload = await response.json();

      if (!response.ok) {
        const detail = Array.isArray(payload.message)
          ? payload.message.join(", ")
          : payload.message;
        throw new Error(
          detail || "Errore durante il caricamento delle regioni."
        );
      }

      if (
        !Array.isArray(payload) ||
        payload.some((region) => typeof region !== "string" || !region.trim())
      ) {
        throw new Error(
          "Il server ha restituito un elenco di regioni non valido."
        );
      }

      validRegions = payload.map((region) => region.trim());
      regionOptions.replaceChildren(
        ...validRegions.map((region) => {
          const option = document.createElement("option");
          option.value = region;
          return option;
        })
      );
      regionsLoaded = true;
      regionInput.disabled = validRegions.length === 0;
      regionStatus.textContent = validRegions.length
        ? "Seleziona una regione dall'elenco."
        : "Nessuna regione disponibile.";
      updateSearchAvailability();
    } catch (error) {
      regionInput.disabled = true;
      regionStatus.textContent = `Impossibile caricare le regioni: ${error.message}`;
      searchButton.disabled = true;
    }
  }

  function findRegion(value) {
    const normalizedValue = value.trim().toLocaleLowerCase("it");
    return (
      validRegions.find(
        (region) => region.toLocaleLowerCase("it") === normalizedValue
      ) || null
    );
  }

  function updateSearchAvailability() {
    const enteredRegion = regionInput.value.trim();
    const region = findRegion(enteredRegion);
    regionInput.setCustomValidity(
      enteredRegion && !region
        ? "Seleziona una regione valida dall'elenco."
        : ""
    );

    if (regionsLoaded) {
      regionStatus.textContent = !enteredRegion
        ? "Seleziona una regione dall'elenco."
        : region
        ? `Regione selezionata: ${region}.`
        : "Regione non valida: seleziona un valore dall'elenco.";
    }

    searchButton.disabled =
      !regionsLoaded || !region || !medicineInput.value.trim() || isSearching;
  }

  function classMapping(classe) {
    switch (classe) {
      case "A":
        return "A - Esenti";
      case "C":
        return "C - A pagamento";
      case "H":
        return "H - Ospedalieri";
      default:
        return classe || "Non disponibile";
    }
  }

  function renderResults(responseDto, medicine, requestedRegion) {
    const farmaci = responseDto.farmaci;
    resultContent.replaceChildren();

    if (farmaci.length === 0) {
      resultContent.append(
        createMessage(
          `Nessun risultato per "${medicine}" nella regione ${requestedRegion}.`
        )
      );
      return;
    }

    farmaci.forEach(function (farmaco) {
      const article = document.createElement("article");
      article.className = "mb-4";

      const title = document.createElement("h2");
      title.className = "h4 card-title";
      title.textContent = farmaco.nome || "Farmaco";
      article.append(title);

      const details = document.createElement("dl");
      details.className = "row mb-0";
      if (farmaco.classe !== "C") {
        appendPayableDetail(details, farmaco, responseDto.regione);
      }
      appendDetail(details, "Classe", classMapping(farmaco.classe));
      appendDetail(details, "Principio attivo", farmaco.principioAttivo);
      appendDetail(details, "Fornitura", farmaco.fornitura);
      appendDetail(details, "Carente", formatBoolean(farmaco.carente));
      if (farmaco.note?.trim()) {
        appendDetail(details, "Note", farmaco.note);
      }
      article.append(details);

      resultContent.append(article);
    });
  }

  function appendPayableDetail(list, farmaco, region) {
    const term = document.createElement("dt");
    term.className = "col-sm-4";
    term.textContent = "Da pagare (non esenti)";

    const description = document.createElement("dd");
    description.className =
      "col-sm-8 d-flex flex-wrap align-items-center gap-2";

    const amount = document.createElement("span");
    amount.className = "fw-semibold";
    amount.textContent = formatOptionalPrice(
      calculateNonExemptCost(farmaco, region)
    );

    const button = document.createElement("button");
    button.className = "btn btn-outline-secondary btn-sm rounded-circle";
    button.type = "button";
    button.textContent = "?";
    button.setAttribute(
      "aria-label",
      `Mostra i prezzi di ${farmaco.nome || "questo farmaco"}`
    );
    button.addEventListener("click", function () {
      const difference = calculatePriceDifference(
        farmaco.prezzoAlPubblico,
        farmaco.prezzoRiferimento
      );
      nonExemptCost.textContent = amount.textContent;
      exemptCost.textContent = formatOptionalPrice(difference);
      regionalBaseCost.textContent = formatOptionalPrice(
        region.costoTicketBase
      );
      medicinePriceDifference.textContent = formatOptionalPrice(difference);
      referencePrice.textContent = formatPrice(farmaco.prezzoRiferimento);
      publicPrice.textContent = formatPrice(farmaco.prezzoAlPubblico);
      priceDialog.showModal();
    });

    const calculationNote = document.createElement("span");
    calculationNote.className = "small text-body-secondary w-100";
    calculationNote.textContent =
      "Calcolato per non esenti sul prezzo massimo della classe.";

    description.append(amount, button);
    description.append(calculationNote);
    list.append(term, description);
  }

  function appendDetail(list, label, value) {
    const term = document.createElement("dt");
    term.className = "col-sm-4";
    term.textContent = label;

    const description = document.createElement("dd");
    description.className = "col-sm-8";
    description.textContent =
      value === null || value === undefined || value === ""
        ? "Non disponibile"
        : String(value);

    list.append(term, description);
  }

  function formatOptionalPrice(value) {
    return value === null || value === undefined || value === ""
      ? "Non disponibile"
      : formatPrice(value);
  }

  function formatPrice(value) {
    if (value === null || value === undefined || value === "") {
      return "Non disponibile";
    }

    const amount = parsePrice(value);
    return amount !== null
      ? new Intl.NumberFormat("it-IT", {
          style: "currency",
          currency: "EUR",
        }).format(amount)
      : String(value);
  }

  function calculatePriceDifference(publicPriceValue, referencePriceValue) {
    const publicAmount = parsePrice(publicPriceValue);
    const referenceAmount = parsePrice(referencePriceValue);

    if (publicAmount === null && referenceAmount === null) { // reference amount fa sempre fallback a 0
      return null;
    }

    return Math.max(0, publicAmount - referenceAmount ?? 0);
  }

  function calculateNonExemptCost(farmaco, region) {
    const regionalBase = parsePrice(region.costoTicketBase);
    const medicineDifference = calculatePriceDifference(
      farmaco.prezzoAlPubblico,
      farmaco.prezzoRiferimento
    );

    if (regionalBase === null || medicineDifference === null) {
      return null;
    }

    return regionalBase + medicineDifference;
  }

  function parsePrice(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const amount = Number(value);
    return Number.isFinite(amount) ? amount : null;
  }

  function formatBoolean(value) {
    if (value === true) {
      return "Sì";
    }
    if (value === false) {
      return "No";
    }
    return "Non disponibile";
  }

  function createMessage(text, className = "") {
    const message = document.createElement("p");
    message.className = `mb-0 ${className}`.trim();
    message.textContent = text;
    return message;
  }
});
