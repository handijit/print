import { defineTable, schemaTable } from "@handijitcom/data";
import type { TableDefinition } from "@handijitcom/data";

const PREFIX = "print_";

// The package's tables as `@handijitcom/data`'s table registry knows them (ORTAK §2, prefix
// `print_`). Both are auxiliary (yardımcı): a printer and its jobs belong to the installation the
// printer is attached to and are never synced. `PRINT_SCHEMA_V1_SQL` makes the same tables.

const printer = /* @__PURE__ */ defineTable({
  name: "print_printer",
  prefix: PREFIX,
  class: "auxiliary",
  key: ["id"],
  columns: {
    id: { type: "integer" },
    name: { type: "text", specName: "ad" },
    connection: { type: "text", specName: "baglanti" },
    address: { type: "text", specName: "adres" },
    language: { type: "text", specName: "dil" },
    media: { type: "text", specName: "kagit_turu" },
    dpi: { type: "integer", specName: "cozunurluk" },
    width_um: { type: "integer", specName: "kagit_genisligi" },
    height_um: { type: "integer", specName: "kagit_yuksekligi" },
    gap_um: { type: "integer", specName: "etiket_araligi" },
    code_page: { type: "text", nullable: true, specName: "kod_sayfasi" },
    direction: { type: "integer", nullable: true, specName: "yon" },
    fallback_printer_id: {
      type: "integer",
      nullable: true,
      references: "print_printer",
      specName: "yedek_yazici",
    },
    is_default: { type: "boolean", specName: "varsayilan" },
    status: { type: "text", specName: "durum" },
    created_at: { type: "instant", specName: "olusturma" },
    updated_at: { type: "instant", specName: "guncelleme" },
  },
  description:
    "A printer of this installation: how it is reached, its language, its paper (micrometres) and its fallback; one default per media.",
});

const job = /* @__PURE__ */ defineTable({
  name: "print_job",
  prefix: PREFIX,
  class: "auxiliary",
  key: ["id"],
  columns: {
    id: { type: "integer" },
    queued_at: { type: "instant", specName: "kuyruga_girme" },
    kind: { type: "text", specName: "tur" },
    title: { type: "text", specName: "baslik" },
    template_id: { type: "text", nullable: true, specName: "sablon_id" },
    template_revision: {
      type: "integer",
      nullable: true,
      specName: "sablon_surumu",
    },
    printer_id: {
      type: "integer",
      nullable: true,
      references: "print_printer",
      specName: "yazici_id",
    },
    printer_name: { type: "text", specName: "yazici_adi" },
    target: { type: "text", specName: "hedef" },
    labels: { type: "integer", specName: "etiket_sayisi" },
    copies: { type: "integer", specName: "kopya" },
    origin: { type: "text", specName: "kaynak" },
    source_type: { type: "text", nullable: true, specName: "kaynak_turu" },
    source_id: { type: "text", nullable: true, specName: "kaynak_id" },
    user_id: { type: "text", nullable: true, specName: "kullanici" },
    device: { type: "text", nullable: true, specName: "cihaz" },
    items: { type: "json", specName: "basilanlar" },
    payload_kind: { type: "text", nullable: true, specName: "icerik_turu" },
    payload: { type: "blob", nullable: true, specName: "icerik" },
    page_width_um: {
      type: "integer",
      nullable: true,
      specName: "sayfa_genisligi",
    },
    page_height_um: {
      type: "integer",
      nullable: true,
      specName: "sayfa_yuksekligi",
    },
    fallback_printer_id: {
      type: "integer",
      nullable: true,
      references: "print_printer",
      specName: "yedek_yazici",
    },
    fallback_payload_kind: {
      type: "text",
      nullable: true,
      specName: "yedek_icerik_turu",
    },
    fallback_payload: {
      type: "blob",
      nullable: true,
      specName: "yedek_icerik",
    },
    status: { type: "text", specName: "durum" },
    attempts: { type: "integer", specName: "deneme" },
    error: { type: "text", nullable: true, specName: "hata" },
    started_at: { type: "instant", nullable: true, specName: "baslama" },
    finished_at: { type: "instant", nullable: true, specName: "bitis" },
  },
  description:
    "The print queue and its history: what was printed, for whom and where, its state, and the rendered payload until it is printed.",
});

/** The package's tables by name, for the registry and the README. */
const PRINT_TABLES: Readonly<Record<string, TableDefinition>> = Object.freeze({
  print_printer: printer,
  print_job: job,
  print_schema: /* @__PURE__ */ schemaTable(PREFIX),
});

export { PRINT_TABLES };
