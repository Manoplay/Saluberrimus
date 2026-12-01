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

    const equivalentRequests = new Map();
    farmaci.forEach(function (farmaco, index) {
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

      if (farmaco.gruppoEquivalenza) {
        appendEquivalentMedicines(
          article,
          farmaco,
          index,
          responseDto.regione,
          equivalentRequests
        );
      }

      resultContent.append(article);
    });
  }

  async function appendEquivalentMedicines(
    article,
    farmaco,
    index,
    region,
    equivalentRequests
  ) {
    const button = document.createElement("button");
    button.className = "btn btn-outline-primary btn-sm mt-3";
    button.type = "button";
    button.textContent = "Mostra farmaci equivalenti";
    button.setAttribute("aria-expanded", "false");
    button.hidden = true;

    const panel = document.createElement("div");
    panel.className = "d-none mt-3";
    panel.id = `equivalentMedicines-${index}`;
    button.setAttribute("aria-controls", panel.id);

    article.append(button, panel);

    try {
      const equivalents = await loadEquivalentMedicines(
        farmaco,
        equivalentRequests
      );
      const otherMedicines = equivalents.filter(
        (equivalent) =>
          normalizeMedicineName(equivalent.nome) !==
          normalizeMedicineName(farmaco.nome)
      );
      if (otherMedicines.length === 0) {
        button.remove();
        panel.remove();
        return;
      }

      button.hidden = false;
      button.addEventListener("click", function () {
        const isExpanded = button.getAttribute("aria-expanded") === "true";
        panel.classList.toggle("d-none", isExpanded);
        button.setAttribute("aria-expanded", String(!isExpanded));
        if (!isExpanded) {
          renderEquivalentMedicines(panel, otherMedicines, region);
        }
      });
    } catch (error) {
      button.remove();
      panel.remove();
      article.append(
        createMessage(
          `Impossibile verificare i farmaci equivalenti: ${error.message}`,
          "small text-danger"
        )
      );
    }
  }

  function loadEquivalentMedicines(farmaco, equivalentRequests) {
    const normalizedName = normalizeMedicineName(farmaco.nome);
    const key = `${farmaco.classe}:${farmaco.gruppoEquivalenza}:${normalizedName}`;
    if (!equivalentRequests.has(key)) {
      const url = new URL("/farmaci/equivalenti", apiBaseUrl);
      url.searchParams.set("gruppo", farmaco.gruppoEquivalenza);
      url.searchParams.set("classe", farmaco.classe);
      url.searchParams.set("nome", farmaco.nome);

      equivalentRequests.set(
        key,
        fetch(url).then(async (response) => {
          const equivalents = await response.json();
          if (!response.ok) {
            const detail = Array.isArray(equivalents?.message)
              ? equivalents.message.join(", ")
              : equivalents?.message;
            throw new Error(
              detail ||
                "Errore durante il caricamento dei farmaci equivalenti."
            );
          }
          if (
            !Array.isArray(equivalents) ||
            equivalents.some(
              (medicine) =>
                typeof medicine?.nome !== "string" ||
                !(
                  medicine.prezzo === null ||
                  typeof medicine.prezzo === "number"
                )
            )
          ) {
            throw new Error("Il server ha restituito equivalenti non validi.");
          }
          return equivalents;
        })
      );
    }

    return equivalentRequests.get(key);
  }

  function normalizeMedicineName(value) {
    return value
      .normalize("NFKC")
      .trim()
      .replace(/\s+/gu, " ")
      .toLocaleLowerCase("it");
  }

  function renderEquivalentMedicines(container, equivalents, region) {
    if (equivalents.length === 0) {
      container.replaceChildren(
        createMessage("Nessun farmaco equivalente disponibile.")
      );
      return;
    }

    const table = document.createElement("table");
    table.className = "table table-sm table-striped mb-0";

    const header = document.createElement("thead");
    const headerRow = document.createElement("tr");
    ["Nome", "Prezzo per esenti", "Prezzo per non esenti"].forEach((label) => {
      const cell = document.createElement("th");
      cell.scope = "col";
      cell.textContent = label;
      headerRow.append(cell);
    });
    header.append(headerRow);

    const body = document.createElement("tbody");
    equivalents.forEach((equivalent) => {
      const row = document.createElement("tr");
      const name = document.createElement("td");
      name.textContent = equivalent.nome;
      const exemptPrice = document.createElement("td");
      exemptPrice.textContent = formatOptionalPrice(equivalent.prezzo);
      const nonExemptPrice = document.createElement("td");
      nonExemptPrice.textContent = formatOptionalPrice(
        calculateEquivalentNonExemptCost(equivalent, region)
      );
      row.append(name, exemptPrice, nonExemptPrice);
      body.append(row);
    });

    table.append(header, body);
    container.replaceChildren(table);
  }

  function calculateEquivalentNonExemptCost(equivalent, region) {
    return addRegionalBaseTicket(equivalent.prezzo, region);
  }

  function calculateNonExemptCost(farmaco, region) {
    const medicineDifference = calculatePriceDifference(
      farmaco.prezzoAlPubblico,
      farmaco.prezzoRiferimento
    );
    return addRegionalBaseTicket(medicineDifference, region);
  }

  function addRegionalBaseTicket(medicineDifference, region) {
    const regionalBase = parsePrice(region.costoTicketBase);
    if (regionalBase === null || medicineDifference === null) {
      return null;
    }

    return regionalBase + medicineDifference;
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
    const referenceAmount = parsePrice(referencePriceValue);

    if (referenceAmount === null || referenceAmount === 0) {
      return 0;
    }

    const publicAmount = parsePrice(publicPriceValue);
    if (publicAmount === null) {
      return null;
    }

    return Math.max(0, publicAmount - referenceAmount);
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
