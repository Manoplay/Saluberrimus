import os
import unicodedata
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Set, Tuple

import pandas as pd
import psycopg2
from dotenv import load_dotenv
from psycopg2.extras import execute_values


DATA_DIR = Path(__file__).resolve().parent
FILES_BY_CLASS = {
    "A": "classeA.csv",
    "C": "classeC.csv",
    "H": "classeH.csv",
}
TRANSPARENCY_FILE = "trasparenza.csv"
SHORTAGE_FILE = "carenti.csv"

COLUMN_ALIASES = {
    "nome": (
        "denominazioneeconfezione",
        "denominazionefarmaco",
        "denominazionefarmacoconlinkallepar",
    ),
    "principio_attivo": ("principioattivo",),
    "prezzo_al_pubblico": ("prezzoalpubblico",),
    "prezzo_riferimento": ("prezzoexfactory", "prezzoriferimentossn"),
    "aic": ("aic", "codiceaic", "aicfarmaco"),
    "gruppo_equivalenza": (
        "codicegruppoequivalenza",
        "gruppoequivalenza",
    ),
}

CREATE_REGIONI_SQL = """
CREATE TABLE IF NOT EXISTS regioni (
    nome TEXT PRIMARY KEY,
    costo_ticket_base NUMERIC,
    url_prontuario TEXT,
    costo_ticket_esenti NUMERIC,
    note_regionali TEXT
)
"""

INSERT_AIFA_REGION_SQL = """
INSERT INTO regioni (nome)
VALUES ('AIFA')
ON CONFLICT (nome) DO NOTHING
"""

CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS farmaci (
    nome TEXT NOT NULL,
    regione_nome TEXT NOT NULL,
    prezzo_riferimento NUMERIC,
    prezzo_al_pubblico NUMERIC,
    classe TEXT NOT NULL,
    principio_attivo TEXT NOT NULL,
    fornitura TEXT,
    carente BOOLEAN NOT NULL DEFAULT FALSE,
    note TEXT NOT NULL DEFAULT '',
    gruppo_equivalenza TEXT,
    aic TEXT NOT NULL,
    CONSTRAINT fk_farmaci_regione FOREIGN KEY (regione_nome)
        REFERENCES regioni (nome)
)
"""

MIGRATE_REGIONE_COLUMN_SQL = """
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'farmaci'
          AND column_name = 'regione'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = current_schema()
              AND table_name = 'farmaci'
              AND column_name = 'regione_nome'
        ) THEN
            ALTER TABLE farmaci RENAME COLUMN regione TO regione_nome;
        ELSE
            UPDATE farmaci SET regione_nome = regione WHERE regione_nome IS NULL;
            ALTER TABLE farmaci DROP COLUMN regione;
        END IF;
    END IF;
END
$$
"""

ADD_REGIONE_NOME_COLUMN_SQL = """
ALTER TABLE farmaci ADD COLUMN IF NOT EXISTS regione_nome TEXT
"""

ADD_GRUPPO_EQUIVALENZA_COLUMN_SQL = """
ALTER TABLE farmaci
ADD COLUMN IF NOT EXISTS gruppo_equivalenza TEXT
"""

SET_DEFAULT_REGION_SQL = """
UPDATE farmaci SET regione_nome = 'AIFA' WHERE regione_nome IS NULL
"""

SEED_EXISTING_REGIONS_SQL = """
INSERT INTO regioni (nome)
SELECT DISTINCT regione_nome FROM farmaci WHERE regione_nome IS NOT NULL
ON CONFLICT (nome) DO NOTHING
"""

ADD_REGIONE_FOREIGN_KEY_SQL = """
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_farmaci_regione'
          AND conrelid = 'farmaci'::regclass
    ) THEN
        ALTER TABLE farmaci
        ADD CONSTRAINT fk_farmaci_regione
        FOREIGN KEY (regione_nome) REFERENCES regioni (nome);
    END IF;
END
$$
"""

INSERT_SQL = """
INSERT INTO farmaci (
    nome, regione_nome, prezzo_riferimento, prezzo_al_pubblico, classe,
    principio_attivo, fornitura, carente, note, gruppo_equivalenza, aic
) VALUES %s
"""


def normalize_column(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", str(value).replace("\ufeff", ""))
    return "".join(character.lower() for character in decomposed if character.isalnum())


def find_column(
    dataframe: pd.DataFrame, field: str, required: bool = True
) -> Optional[str]:
    aliases = COLUMN_ALIASES[field]
    normalized_columns = {
        normalize_column(column): column for column in dataframe.columns
    }

    for alias in aliases:
        if alias in normalized_columns:
            return normalized_columns[alias]

    if not required:
        return None

    available = ", ".join(str(column) for column in dataframe.columns)
    raise ValueError(
        "Missing required column for {!r}; available columns: {}".format(
            field, available
        )
    )


def find_transparency_public_price_column(dataframe: pd.DataFrame) -> str:
    candidates = [
        column
        for column in dataframe.columns
        if normalize_column(column).startswith("prezzopubblico")
    ]
    if len(candidates) != 1:
        raise ValueError(
            "Expected one public price column in transparency CSV; found: {}".format(
                ", ".join(str(column) for column in candidates) or "none"
            )
        )
    return candidates[0]


def cell_text(value: object) -> str:
    if value is None or pd.isna(value):
        return ""
    return str(value).strip()


def normalize_aic(value: object) -> str:
    return cell_text(value).lstrip("0")


def parse_price(value: object) -> Optional[Decimal]:
    price, _ = parse_price_with_unit(value)
    return price


def parse_price_with_unit(value: object) -> Tuple[Optional[Decimal], Optional[str]]:
    text = cell_text(value)
    if not text or text == "-":
        return None, None

    unit = None
    if "/" in text:
        text, raw_unit = text.rsplit("/", 1)
        normalized_unit = unicodedata.normalize("NFKC", raw_unit).strip().lower()
        if normalized_unit != "m3":
            raise ValueError("Unsupported price unit: {!r}".format(raw_unit))
        unit = "m³"

    normalized = text.replace("€", "").replace("\xa0", "").replace(" ", "")
    if "," in normalized:
        normalized = normalized.replace(".", "").replace(",", ".")

    try:
        return Decimal(normalized), unit
    except InvalidOperation as error:
        raise ValueError("Invalid price value: {!r}".format(text.strip())) from error


def records_from_dataframe(
    dataframe: pd.DataFrame,
    medicine_class: str,
    transparency_prices: Optional[
        Dict[str, Tuple[Optional[Decimal], Optional[Decimal]]]
    ] = None,
    shortage_aics: Optional[Set[str]] = None,
) -> List[Tuple[object, ...]]:
    columns = {
        field: find_column(dataframe, field, required=field not in (
            "prezzo_riferimento",
            "prezzo_al_pubblico",
            "gruppo_equivalenza",
        ))
        for field in COLUMN_ALIASES
    }
    shortage_aic_set = shortage_aics if shortage_aics is not None else set()
    shortage_aic_prefixes = set()
    if medicine_class == "C" and shortage_aic_set:
        shortage_aic_prefixes = {
            aic[:length]
            for aic in shortage_aic_set
            for length in range(5, len(aic))
        }
    records = []

    for _, row in dataframe.iterrows():
        name = cell_text(row[columns["nome"]])
        aic = cell_text(row[columns["aic"]])
        active_ingredient = cell_text(row[columns["principio_attivo"]])
        if not name and not aic and not active_ingredient:
            continue
        if not name or not aic:
            raise ValueError(
                "Incomplete row in class {} CSV (name and AIC are required)".format(
                    medicine_class
                )
            )
        normalized_aic = normalize_aic(aic)
        carente = (
            normalized_aic in shortage_aic_set
            or normalized_aic in shortage_aic_prefixes
        )

        if medicine_class == "A":
            transparency_prices_for_aic = (transparency_prices or {}).get(
                normalize_aic(aic), (None, None)
            )
            transparency_reference, transparency_public = (
                transparency_prices_for_aic
            )
            if transparency_reference is None and columns["prezzo_riferimento"]:
                reference_price, reference_unit = parse_price_with_unit(
                    row[columns["prezzo_riferimento"]]
                )
            else:
                reference_price, reference_unit = transparency_reference, None
            if transparency_public is None and columns["prezzo_al_pubblico"]:
                public_price, public_unit = parse_price_with_unit(
                    row[columns["prezzo_al_pubblico"]]
                )
            else:
                public_price, public_unit = transparency_public, None
            price_units = {
                unit for unit in (reference_unit, public_unit) if unit
            }
        else:
            reference_price, reference_unit = (
                parse_price_with_unit(row[columns["prezzo_riferimento"]])
                if columns["prezzo_riferimento"]
                else (None, None)
            )
            public_price, public_unit = (
                parse_price_with_unit(row[columns["prezzo_al_pubblico"]])
                if columns["prezzo_al_pubblico"]
                else (None, None)
            )
            price_units = {
                unit for unit in (reference_unit, public_unit) if unit
            }
        if len(price_units) > 1:
            raise ValueError(
                "Different price units in class {} CSV for AIC {}".format(
                    medicine_class, aic
                )
            )
        note = (
            "Prezzi espressi in €/{}".format(price_units.pop())
            if price_units
            else ""
        )
        equivalence_group = (
            cell_text(row[columns["gruppo_equivalenza"]])
            if columns["gruppo_equivalenza"]
            else ""
        )
        records.append(
            (
                name,
                "AIFA",
                reference_price,
                public_price,
                medicine_class,
                active_ingredient,
                None,
                carente,
                note,
                equivalence_group or None,
                aic,
            )
        )

    return records


def load_transparency_prices(
    filename: str = TRANSPARENCY_FILE,
) -> Dict[str, Tuple[Optional[Decimal], Optional[Decimal]]]:
    path = DATA_DIR / filename
    if not path.is_file():
        raise FileNotFoundError("Required CSV file not found: {}".format(path))

    read_options = {
        "sep": ";",
        "encoding": "cp1252",
        "dtype": str,
        "keep_default_na": False,
    }
    headers = pd.read_csv(path, nrows=0, **read_options)
    columns = {
        "aic": find_column(headers, "aic"),
        "prezzo_riferimento": find_column(headers, "prezzo_riferimento"),
        "prezzo_al_pubblico": find_transparency_public_price_column(headers),
    }
    dataframe = pd.read_csv(path, usecols=list(columns.values()), **read_options)

    prices_by_aic = {}
    conflicting_aics = set()
    for _, row in dataframe.iterrows():
        aic = normalize_aic(row[columns["aic"]])
        if not aic:
            continue

        prices = (
            parse_price(row[columns["prezzo_riferimento"]]),
            parse_price(row[columns["prezzo_al_pubblico"]]),
        )
        if aic in prices_by_aic and prices_by_aic[aic] != prices:
            conflicting_aics.add(aic)
        else:
            prices_by_aic[aic] = prices

    for aic in conflicting_aics:
        prices_by_aic.pop(aic, None)

    return prices_by_aic


def load_shortage_aics(filename: str = SHORTAGE_FILE) -> Set[str]:
    path = DATA_DIR / filename
    if not path.is_file():
        raise FileNotFoundError("Required CSV file not found: {}".format(path))

    read_options = {
        "sep": ";",
        "encoding": "cp1252",
        "dtype": str,
        "keep_default_na": False,
    }
    headers = pd.read_csv(path, nrows=0, **read_options)
    aic_column = find_column(headers, "aic")
    dataframe = pd.read_csv(
        path, usecols=[aic_column], **read_options
    )

    aics: Set[str] = set()
    for value in dataframe[aic_column]:
        normalized_aic = normalize_aic(value)
        if normalized_aic:
            aics.add(normalized_aic)
    return aics


def load_dataframe(filename: str) -> pd.DataFrame:
    path = DATA_DIR / filename
    if not path.is_file():
        raise FileNotFoundError("Required CSV file not found: {}".format(path))

    read_options = {
        "sep": ";",
        "encoding": "latin-1",
        "dtype": str,
        "keep_default_na": False,
    }
    headers = pd.read_csv(path, nrows=0, **read_options)
    selected_columns = []
    for field in COLUMN_ALIASES:
        column = find_column(
            headers,
            field,
            required=field in ("nome", "principio_attivo", "aic"),
        )
        if column is not None:
            selected_columns.append(column)

    return pd.read_csv(path, usecols=selected_columns, **read_options)


def collect_records(
    loader=load_dataframe,
    transparency_loader=load_transparency_prices,
    shortage_loader=load_shortage_aics,
) -> Dict[str, List[Tuple[object, ...]]]:
    records_by_class = {}
    transparency_prices = transparency_loader()
    shortage_aics = shortage_loader()
    for medicine_class, filename in FILES_BY_CLASS.items():
        dataframe = loader(filename)
        records_by_class[medicine_class] = records_from_dataframe(
            dataframe,
            medicine_class,
            transparency_prices if medicine_class == "A" else None,
            shortage_aics,
        )
        print(
            "Classe {} ({}): {} record letti".format(
                medicine_class, filename, len(records_by_class[medicine_class])
            )
        )
    return records_by_class


def database_config() -> Dict[str, object]:
    ingestor_dir = Path(__file__).resolve().parent
    env_path = ingestor_dir.parent / "application" / ".env"
    load_dotenv(env_path)

    required_keys = {
        "host": "DB_HOST",
        "user": "DB_USERNAME",
        "password": "DB_PASSWORD",
        "dbname": "DB_DATABASE",
    }
    config = {}
    for parameter, env_key in required_keys.items():
        value = os.getenv(env_key)
        if not value:
            raise RuntimeError(
                "Missing {} in environment or {}".format(env_key, env_path)
            )
        config[parameter] = value

    port = os.getenv("DB_PORT", "5432")
    try:
        config["port"] = int(port)
    except ValueError as error:
        raise RuntimeError("DB_PORT must be an integer") from error

    return config


def write_records(records_by_class: Dict[str, Sequence[Tuple[object, ...]]]) -> int:
    records = [
        record
        for class_records in records_by_class.values()
        for record in class_records
    ]
    if not records:
        raise RuntimeError("No farmaci records were downloaded; database unchanged")

    with psycopg2.connect(**database_config()) as connection:
        with connection.cursor() as cursor:
            cursor.execute(CREATE_REGIONI_SQL)
            cursor.execute(INSERT_AIFA_REGION_SQL)
            cursor.execute(CREATE_TABLE_SQL)
            cursor.execute(MIGRATE_REGIONE_COLUMN_SQL)
            cursor.execute(ADD_REGIONE_NOME_COLUMN_SQL)
            cursor.execute(ADD_GRUPPO_EQUIVALENZA_COLUMN_SQL)
            cursor.execute(SET_DEFAULT_REGION_SQL)
            cursor.execute(SEED_EXISTING_REGIONS_SQL)
            cursor.execute(
                "ALTER TABLE farmaci ALTER COLUMN regione_nome SET NOT NULL"
            )
            cursor.execute(ADD_REGIONE_FOREIGN_KEY_SQL)
            cursor.execute("TRUNCATE TABLE farmaci")
            execute_values(cursor, INSERT_SQL, records, page_size=1000)

    return len(records)


def main() -> None:
    records_by_class = collect_records()
    total = write_records(records_by_class)
    print("Import completato: {} record inseriti nella tabella farmaci.".format(total))


if __name__ == "__main__":
    main()
