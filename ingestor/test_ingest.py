import unittest
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import MagicMock, patch

import pandas as pd

import ingest


class RecordsFromDataframeTests(unittest.TestCase):
    def test_loads_local_csv_and_keeps_only_relevant_columns(self):
        with TemporaryDirectory() as temporary_directory:
            csv_path = Path(temporary_directory) / "classeC.csv"
            csv_path.write_text(
                "  DENOMINAZIONE FARMACO (con link all'EPAR);"
                "PRINCIPIO ATTIVO;  AIC Farmaco;colonna non usata\n"
                "Farmaco C;Principio;049123456;valore ignorato\n",
                encoding="latin-1",
            )

            with patch.object(ingest, "DATA_DIR", Path(temporary_directory)):
                dataframe = ingest.load_dataframe("classeC.csv")

        self.assertEqual(len(dataframe.columns), 3)
        records = ingest.records_from_dataframe(dataframe, "C")
        self.assertEqual(records[0][0], "Farmaco C")
        self.assertEqual(records[0][-1], "049123456")

    def test_marks_class_c_shortage_by_abbreviated_aic_root(self):
        dataframe = pd.DataFrame(
            [
                {
                    "Denominazione e Confezione": "Farmaco carente",
                    "Principio attivo": "Principio",
                    "AIC": "043615",
                },
                {
                    "Denominazione e Confezione": "Farmaco disponibile",
                    "Principio attivo": "Principio",
                    "AIC": "045348044",
                },
            ]
        )

        records = ingest.records_from_dataframe(
            dataframe, "C", shortage_aics={"43615057"}
        )

        self.assertEqual([record[7] for record in records], [True, False])

    def test_marks_classes_a_and_h_by_full_aic(self):
        dataframe = pd.DataFrame(
            [
                {
                    "Denominazione e Confezione": "Farmaco carente",
                    "Principio attivo": "Principio",
                    "AIC": "045348036",
                }
            ]
        )

        for medicine_class in ("A", "H"):
            records = ingest.records_from_dataframe(
                dataframe,
                medicine_class,
                transparency_prices={},
                shortage_aics={"45348036"},
            )
            self.assertTrue(records[0][7], medicine_class)

    def test_reads_equivalence_group_and_keeps_it_empty_when_missing(self):
        dataframe = pd.DataFrame(
            [
                {
                    "Denominazione e Confezione": "Farmaco A",
                    "Principio attivo": "Principio",
                    "Codice Gruppo Equivalenza": "N4B",
                    "AIC": "043658032",
                }
            ]
        )

        class_a_record = ingest.records_from_dataframe(dataframe, "A")[0]
        class_c_record = ingest.records_from_dataframe(
            dataframe.drop(columns=["Codice Gruppo Equivalenza"]), "C"
        )[0]

        self.assertEqual(class_a_record[-2], "N4B")
        self.assertIsNone(class_c_record[-2])

    def test_loads_shortage_aics_from_local_csv(self):
        with TemporaryDirectory() as temporary_directory:
            csv_path = Path(temporary_directory) / "carenti.csv"
            csv_path.write_text(
                "Nome medicinale;Codice AIC\n"
                "Farmaco;045348036\n"
                "Farmaco senza codice;\n",
                encoding="cp1252",
            )

            with patch.object(ingest, "DATA_DIR", Path(temporary_directory)):
                aics = ingest.load_shortage_aics()

        self.assertEqual(aics, {"45348036"})

    def test_class_a_falls_back_to_public_price_when_aic_is_missing(self):
        dataframe = pd.DataFrame(
            [
                {
                    "Principio attivo": "Principio",
                    "Denominazione e Confezione": "Farmaco A",
                    "Prezzo al pubblico €": "60,69",
                    "AIC": "043658032",
                }
            ]
        )

        records = ingest.records_from_dataframe(dataframe, "A", {})

        self.assertEqual(records[0][2:4], (None, Decimal("60.69")))

    def test_reads_class_a_prices_from_transparency_by_normalized_aic(self):
        dataframe = pd.DataFrame(
            [
                {
                    "Principio attivo": "Principio",
                    "Denominazione e Confezione": "Farmaco A",
                    "Prezzo al pubblico €": "60,69",
                    "AIC": "043658032",
                }
            ]
        )

        records = ingest.records_from_dataframe(
            dataframe,
            "A",
            {"43658032": (Decimal("5.63"), Decimal("8.04"))},
        )

        self.assertEqual(
            records[0][2:4],
            (Decimal("5.63"), Decimal("8.04")),
        )

    def test_class_a_falls_back_only_for_a_missing_transparency_price(self):
        dataframe = pd.DataFrame(
            [
                {
                    "Principio attivo": "Principio",
                    "Denominazione e Confezione": "Farmaco A",
                    "Prezzo al pubblico €": "60,69",
                    "AIC": "043658032",
                }
            ]
        )

        records = ingest.records_from_dataframe(
            dataframe,
            "A",
            {"43658032": (Decimal("5.63"), None)},
        )

        self.assertEqual(
            records[0][2:4],
            (Decimal("5.63"), Decimal("60.69")),
        )

    def test_loads_transparency_prices_and_skips_conflicting_aics(self):
        with TemporaryDirectory() as temporary_directory:
            csv_path = Path(temporary_directory) / "trasparenza.csv"
            csv_path.write_text(
                "AIC;Prezzo riferimento SSN;"
                "Prezzo Pubblico 16 novembre 2026\n"
                "043658032;5,63 €;8,04 €\n"
                "43658032;5,63 €;8,04 €\n"
                "00000001;1,00 €;1,50 €\n"
                "1;1,10 €;1,50 €\n",
                encoding="cp1252",
            )

            with patch.object(ingest, "DATA_DIR", Path(temporary_directory)):
                prices = ingest.load_transparency_prices()

        self.assertEqual(
            prices,
            {
                "43658032": (Decimal("5.63"), Decimal("8.04")),
            },
        )

    def test_reads_class_h_ex_factory_and_newline_aic_header(self):
        dataframe = pd.DataFrame(
            [
                {
                    "Principio attivo": "Principio",
                    "Denominazione e Confezione": "Farmaco H",
                    "Prezzo al pubblico €": "170,27",
                    "Prezzo Ex-factory €": "103,16",
                    "Codice \nAIC": "044669012",
                }
            ]
        )

        records = ingest.records_from_dataframe(dataframe, "H")

        self.assertEqual(records[0][2], Decimal("103.16"))
        self.assertEqual(records[0][3], Decimal("170.27"))
        self.assertEqual(records[0][-1], "044669012")

    def test_keeps_cubic_meter_unit_in_note(self):
        dataframe = pd.DataFrame(
            [
                {
                    "Principio attivo": "Ossigeno",
                    "Denominazione e Confezione": "OSSIGENO",
                    "Prezzo al pubblico €": "6,55/m³",
                    "Prezzo Ex-factory €": "4,20/m³",
                    "Codice \nAIC": "003456789",
                }
            ]
        )

        record = ingest.records_from_dataframe(dataframe, "H")[0]

        self.assertEqual(record[2:4], (Decimal("4.20"), Decimal("6.55")))
        self.assertEqual(record[8], "Prezzi espressi in €/m³")

    def test_reads_class_cnn_columns_without_prices(self):
        dataframe = pd.DataFrame(
            [
                {
                    "DENOMINAZIONE FARMACO (con link all'EPAR)": "Farmaco C",
                    "PRINCIPIO ATTIVO": "Principio",
                    "AIC Farmaco": "049123456",
                }
            ]
        )

        records = ingest.records_from_dataframe(dataframe, "C")

        self.assertEqual(records[0][0], "Farmaco C")
        self.assertEqual(records[0][2:4], (None, None))
        self.assertEqual(records[0][-1], "049123456")

    def test_keeps_cnn_rows_without_active_ingredient_and_skips_empty_rows(self):
        dataframe = pd.DataFrame(
            [
                {
                    "DENOMINAZIONE FARMACO": "Recarbrio",
                    "PRINCIPIO ATTIVO": "",
                    "AIC Farmaco": "048537",
                },
                {
                    "DENOMINAZIONE FARMACO": "",
                    "PRINCIPIO ATTIVO": "",
                    "AIC Farmaco": "",
                },
            ]
        )

        records = ingest.records_from_dataframe(dataframe, "C")

        self.assertEqual(len(records), 1)
        self.assertEqual(records[0][0], "Recarbrio")
        self.assertEqual(records[0][5], "")
        self.assertEqual(records[0][-1], "048537")


class WriteRecordsTests(unittest.TestCase):
    def test_truncates_and_inserts_inside_database_transaction(self):
        connection = MagicMock()
        connection.__enter__.return_value = connection
        cursor = MagicMock()
        connection.cursor.return_value.__enter__.return_value = cursor
        records = [
            (
                "Farmaco",
                "AIFA",
                None,
                None,
                "A",
                "Principio",
                None,
                False,
                "",
                None,
                "123",
            )
        ]

        with (
            patch.object(ingest, "database_config", return_value={"host": "db"}),
            patch.object(ingest.psycopg2, "connect", return_value=connection),
            patch.object(ingest, "execute_values") as execute_values,
        ):
            count = ingest.write_records({"A": records})

        self.assertEqual(count, 1)
        statements = [call.args[0] for call in cursor.execute.call_args_list]
        self.assertIn(ingest.CREATE_REGIONI_SQL, statements)
        self.assertIn(ingest.INSERT_AIFA_REGION_SQL, statements)
        self.assertIn(ingest.ADD_GRUPPO_EQUIVALENZA_COLUMN_SQL, statements)
        self.assertIn("TRUNCATE TABLE farmaci", statements)
        execute_values.assert_called_once_with(
            cursor, ingest.INSERT_SQL, records, page_size=1000
        )

    def test_empty_import_does_not_connect_or_truncate(self):
        with patch.object(ingest.psycopg2, "connect") as connect:
            with self.assertRaisesRegex(RuntimeError, "database unchanged"):
                ingest.write_records({"A": []})

        connect.assert_not_called()


if __name__ == "__main__":
    unittest.main()
