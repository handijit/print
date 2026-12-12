import type { LabelData, LabelTemplate } from "../../types/label";

const BINDING = /\{([A-Za-z0-9_.]+)\}/g;

/** The field names a text binds with `{field}`, in order, without repeats. */
const fieldsOf = (text: string): string[] => [
  ...new Set([...text.matchAll(BINDING)].map((match) => match[1] as string)),
];

/** Every field a template's texts, barcodes, QR and Data Matrix codes bind, in order, without repeats. */
const templateFields = (template: LabelTemplate): string[] => [
  ...new Set(
    template.items.flatMap((item) => {
      if (item.type === "text") return fieldsOf(item.text);
      if (
        item.type === "barcode" ||
        item.type === "qr" ||
        item.type === "datamatrix"
      ) {
        return fieldsOf(item.value);
      }
      return [];
    })
  ),
];

/**
 * Replaces each `{field}` with its value; a field without a value becomes empty. Only the
 * data's own fields count, so `{constructor}` or `{__proto__}` never print a prototype member.
 */
const bindText = (text: string, data: LabelData): string =>
  text.replace(BINDING, (_match, field: string) =>
    Object.hasOwn(data, field) ? (data[field] ?? "") : ""
  );

export { bindText, fieldsOf, templateFields };
