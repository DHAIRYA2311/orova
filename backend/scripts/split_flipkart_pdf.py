#!/usr/bin/env python3
"""
Lossless vector PDF splitter for Flipkart 1-page (half Shipping Label + half Tax Invoice) PDFs
and 2-page (Page 1 Label + Page 2 Invoice) PDFs.
Outputs JSON summary to stdout.
"""
import json
import sys
from pypdf import PdfReader, PdfWriter


def detect_tax_invoice_split_y(page, page_width: float, page_height: float, lx: float, ly: float):
    """Find the vertical Y coordinate separating the top Label from bottom Tax Invoice."""
    marker_ys = []

    def visitor(text, cm, tm, font_dict, font_size):
        if not text:
            return
        t = " ".join(text.strip().split()).lower()
        if not t:
            return
        # Flipkart bottom-half invoice starts with "Tax Invoice" or "TAX INVOICE"
        if "tax invoice" in t or t.startswith("invoice no"):
            y = float(tm[5]) if tm and len(tm) >= 6 else None
            if y is not None and ly + page_height * 0.25 <= y <= ly + page_height * 0.68:
                marker_ys.append(y)

    try:
        page.extract_text(visitor_text=visitor)
    except Exception:
        pass

    if marker_ys:
        # Place cut slightly above the highest Tax Invoice text baseline (+18pt breathing room)
        top_invoice_y = max(marker_ys) + 18.0
        min_y = ly + page_height * 0.36
        max_y = ly + page_height * 0.62
        split_y = max(min_y, min(max_y, top_invoice_y))
        ratio = (split_y - ly) / page_height if page_height > 0 else 0.50
        return split_y, round(ratio, 4), True

    # Default clean 50/50 horizontal split (top 50% label, bottom 50% invoice)
    return ly + (page_height * 0.50), 0.50, False


def main():
    if len(sys.argv) < 4:
        print(json.dumps({"ok": False, "error": "Usage: split_flipkart_pdf.py <input> <label_out> <invoice_out>"}))
        sys.exit(1)

    in_path, label_out, invoice_out = sys.argv[1], sys.argv[2], sys.argv[3]

    try:
        reader_label = PdfReader(in_path)
        reader_invoice = PdfReader(in_path)
        num_pages = len(reader_label.pages)

        if num_pages == 0:
            print(json.dumps({"ok": False, "error": "Empty PDF"}))
            sys.exit(1)

        label_writer = PdfWriter()
        invoice_writer = PdfWriter()

        # Case A: 2-page PDF where Page 1 = Label and Page 2 = Tax Invoice
        if num_pages >= 2:
            p2_text = (reader_label.pages[1].extract_text() or "").lower()
            if "tax invoice" in p2_text or "invoice" in p2_text or "gstin" in p2_text:
                label_writer.add_page(reader_label.pages[0])
                for idx in range(1, num_pages):
                    invoice_writer.add_page(reader_invoice.pages[idx])
                with open(label_out, "wb") as f:
                    label_writer.write(f)
                with open(invoice_out, "wb") as f:
                    invoice_writer.write(f)
                print(json.dumps({"ok": True, "mode": "multi_page_split", "pages": num_pages, "split_ratio": 1.0}))
                return

        # Case B: Classic Flipkart 1-page half-label (top) + half-invoice (bottom)
        p_lbl = reader_label.pages[0]
        p_inv = reader_invoice.pages[0]

        box = p_lbl.cropbox if p_lbl.cropbox is not None else p_lbl.mediabox
        lx = float(box.left)
        ly = float(box.bottom)
        ux = float(box.right)
        uy = float(box.top)
        width = ux - lx
        height = uy - ly

        split_y, ratio, detected = detect_tax_invoice_split_y(p_lbl, width, height, lx, ly)

        # Top half: Label
        p_lbl.mediabox.lower_left = (lx, split_y)
        p_lbl.mediabox.upper_right = (ux, uy)
        p_lbl.cropbox.lower_left = (lx, split_y)
        p_lbl.cropbox.upper_right = (ux, uy)
        label_writer.add_page(p_lbl)

        # Bottom half: Tax Invoice
        p_inv.mediabox.lower_left = (lx, ly)
        p_inv.mediabox.upper_right = (ux, split_y)
        p_inv.cropbox.lower_left = (lx, ly)
        p_inv.cropbox.upper_right = (ux, split_y)
        invoice_writer.add_page(p_inv)

        with open(label_out, "wb") as f:
            label_writer.write(f)
        with open(invoice_out, "wb") as f:
            invoice_writer.write(f)

        print(json.dumps({
            "ok": True,
            "mode": "cropped_single_page",
            "pages": num_pages,
            "split_ratio": ratio,
            "detected_marker": detected,
        }))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
