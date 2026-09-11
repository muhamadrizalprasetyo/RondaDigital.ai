"""
generate_pdf.py — Compile blueprint_rondadigital.md into a PDF
"""

import os
import re
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import cm
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, HRFlowable
)
from reportlab.pdfgen import canvas

SOURCE_MD = r"C:\Users\Rizal\.gemini\antigravity-ide\brain\84df5a07-5545-4ec3-a1d8-fc2d5aaa2b55\blueprint_rondadigital.md"
OUTPUT_PDF = r"c:\Users\Rizal\Documents\Project\RondaDigital.ai\Blueprint_RondaDigital_AI.pdf"

class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_number(num_pages)
            canvas.Canvas.showPage(self)
        canvas.Canvas.save(self)

    def draw_page_number(self, page_count):
        if self._pageNumber == 1:
            return  # Skip page 1 cover/header
        self.saveState()
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor("#64748B"))
        
        # Header
        self.drawString(1.8 * cm, 28.3 * cm, "RondaDigital.ai — Blueprint & Panduan Project K3 IoT + AI")
        self.setStrokeColor(colors.HexColor("#E2E8F0"))
        self.setLineWidth(0.5)
        self.line(1.8 * cm, 28.1 * cm, 19.2 * cm, 28.1 * cm)
        
        # Footer
        page_text = f"Halaman {self._pageNumber} dari {page_count}"
        self.drawRightString(19.2 * cm, 1.2 * cm, page_text)
        self.drawString(1.8 * cm, 1.2 * cm, "Dokumen Blueprint K3 & IoT — Ditujukan untuk Mahasiswa Baru / Proposal TA")
        self.line(1.8 * cm, 1.6 * cm, 19.2 * cm, 1.6 * cm)
        self.restoreState()

def build_pdf():
    if not os.path.exists(SOURCE_MD):
        print(f"File source tidak ditemukan: {SOURCE_MD}")
        return

    with open(SOURCE_MD, "r", encoding="utf-8") as f:
        md_text = f.read()

    doc = SimpleDocTemplate(
        OUTPUT_PDF,
        pagesize=A4,
        leftMargin=1.8 * cm,
        rightMargin=1.8 * cm,
        topMargin=2.2 * cm,
        bottomMargin=2.2 * cm,
    )

    styles = getSampleStyleSheet()
    
    # Custom styles
    title_style = ParagraphStyle(
        "CoverTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=22,
        leading=26,
        textColor=colors.HexColor("#0F172A"),
        alignment=0,
        spaceAfter=6,
    )

    subtitle_style = ParagraphStyle(
        "CoverSubTitle",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=11,
        leading=15,
        textColor=colors.HexColor("#0284C7"),
        spaceAfter=15,
    )

    h1_style = ParagraphStyle(
        "H1Style",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=15,
        leading=19,
        textColor=colors.HexColor("#0284C7"),
        spaceBefore=14,
        spaceAfter=8,
        keepWithNext=True,
    )

    h2_style = ParagraphStyle(
        "H2Style",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12,
        leading=16,
        textColor=colors.HexColor("#0F172A"),
        spaceBefore=10,
        spaceAfter=6,
        keepWithNext=True,
    )

    h3_style = ParagraphStyle(
        "H3Style",
        parent=styles["Heading3"],
        fontName="Helvetica-Bold",
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#334155"),
        spaceBefore=8,
        spaceAfter=4,
        keepWithNext=True,
    )

    body_style = ParagraphStyle(
        "BodyStyle",
        parent=styles["BodyText"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=14,
        textColor=colors.HexColor("#334155"),
        spaceAfter=6,
    )

    bullet_style = ParagraphStyle(
        "BulletStyle",
        parent=body_style,
        leftIndent=12,
        firstLineIndent=-8,
        spaceAfter=4,
    )

    code_style = ParagraphStyle(
        "CodeStyle",
        fontName="Courier",
        fontSize=8,
        leading=11,
        textColor=colors.HexColor("#0F172A"),
        backColor=colors.HexColor("#F1F5F9"),
        borderColor=colors.HexColor("#CBD5E1"),
        borderWidth=0.5,
        borderPadding=6,
        spaceBefore=4,
        spaceAfter=6,
    )

    callout_style = ParagraphStyle(
        "CalloutStyle",
        fontName="Helvetica-Oblique",
        fontSize=9,
        leading=13,
        textColor=colors.HexColor("#1E293B"),
        backColor=colors.HexColor("#F0F9FF"),
        borderColor=colors.HexColor("#0284C7"),
        borderWidth=1,
        borderPadding=8,
        spaceBefore=6,
        spaceAfter=8,
    )

    story = []

    # Cover banner
    story.append(Paragraph("🛡️ BLUEPRINT PROJECT: RondaDigital.ai", title_style))
    story.append(Paragraph("Sistem Monitoring Keselamatan (K3) & Lingkungan Berbasis IoT & Artificial Intelligence", subtitle_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=colors.HexColor("#0284C7"), spaceAfter=15))

    lines = md_text.split("\n")
    in_code_block = False
    code_lines = []
    in_table = False
    table_rows = []

    for line in lines:
        line_str = line.rstrip()

        # Handle Code Block (Mermaid / Code)
        if line_str.startswith("```"):
            if in_code_block:
                # End of code block
                code_text = "\n".join(code_lines).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                code_p = Paragraph(code_text.replace("\n", "<br/>"), code_style)
                story.append(code_p)
                code_lines = []
                in_code_block = False
            else:
                in_code_block = True
                code_lines = []
            continue

        if in_code_block:
            code_lines.append(line_str)
            continue

        # Handle Blockquotes / Callouts
        if line_str.startswith("> "):
            call_text = line_str[2:]
            call_text = re.sub(r'\*\*(.*?)\*\*', r'<b>\1</b>', call_text)
            call_text = re.sub(r'\*(.*?)\*', r'<i>\1</i>', call_text)
            story.append(Paragraph(call_text, callout_style))
            continue

        # Handle Headings
        if line_str.startswith("# "):
            continue  # Already printed main cover
        elif line_str.startswith("## "):
            h_text = line_str[3:].replace("**", "").strip()
            story.append(Spacer(1, 8))
            story.append(Paragraph(h_text, h1_style))
            continue
        elif line_str.startswith("### "):
            h_text = line_str[4:].replace("**", "").strip()
            story.append(Paragraph(h_text, h2_style))
            continue
        elif line_str.startswith("#### "):
            h_text = line_str[5:].replace("**", "").strip()
            story.append(Paragraph(h_text, h3_style))
            continue

        # Handle Horizontal Rules
        if line_str.startswith("---"):
            story.append(HRFlowable(width="100%", thickness=0.5, color=colors.HexColor("#CBD5E1"), spaceBefore=6, spaceAfter=6))
            continue

        # Handle Markdown Tables
        if "|" in line_str and not in_table:
            if "---" in line_str:
                continue
            in_table = True
            table_rows = []

        if in_table:
            if "|" in line_str and "---" not in line_str:
                cols = [c.strip() for c in line_str.split("|")[1:-1]]
                if cols:
                    table_rows.append(cols)
                continue
            else:
                # Render table
                if table_rows:
                    t_data = []
                    for r_idx, row in enumerate(table_rows):
                        r_data = []
                        for c in row:
                            formatted_c = re.sub(r'\*\*(.*?)\*\*', r'<b>\1</b>', c)
                            formatted_c = re.sub(r'`(.*?)`', r'<font face="Courier">\1</font>', formatted_c)
                            p_s = ParagraphStyle("TableCell", parent=body_style, fontSize=8, leading=11)
                            if r_idx == 0:
                                p_s.fontName = "Helvetica-Bold"
                                p_s.textColor = colors.HexColor("#0F172A")
                            r_data.append(Paragraph(formatted_c, p_s))
                        t_data.append(r_data)
                    
                    t = Table(t_data, colWidths=None)
                    t.setStyle(TableStyle([
                        ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#F1F5F9")),
                        ('TEXTCOLOR', (0,0), (-1,0), colors.HexColor("#0F172A")),
                        ('ALIGN', (0,0), (-1,-1), 'LEFT'),
                        ('VALIGN', (0,0), (-1,-1), 'TOP'),
                        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
                        ('TOPPADDING', (0,0), (-1,-1), 5),
                        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
                    ]))
                    story.append(Spacer(1, 4))
                    story.append(t)
                    story.append(Spacer(1, 6))
                in_table = False
                table_rows = []

        # Handle Bullet points
        if line_str.startswith("* ") or line_str.startswith("- "):
            b_text = line_str[2:]
            b_text = re.sub(r'\*\*(.*?)\*\*', r'<b>\1</b>', b_text)
            b_text = re.sub(r'`(.*?)`', r'<font face="Courier">\1</font>', b_text)
            b_text = re.sub(r'\[(.*?)\]\((.*?)\)', r'<font color="#0284C7"><u>\1</u></font>', b_text)
            story.append(Paragraph(f"• {b_text}", bullet_style))
            continue

        # Handle numbered lists
        if re.match(r'^\d+\.\s', line_str):
            b_text = line_str
            b_text = re.sub(r'\*\*(.*?)\*\*', r'<b>\1</b>', b_text)
            b_text = re.sub(r'`(.*?)`', r'<font face="Courier">\1</font>', b_text)
            story.append(Paragraph(b_text, bullet_style))
            continue

        # Empty lines
        if not line_str:
            continue

        # Regular Body Paragraph
        p_text = line_str
        p_text = re.sub(r'\*\*(.*?)\*\*', r'<b>\1</b>', p_text)
        p_text = re.sub(r'\*(.*?)\*', r'<i>\1</i>', p_text)
        p_text = re.sub(r'`(.*?)`', r'<font face="Courier">\1</font>', p_text)
        p_text = re.sub(r'\[(.*?)\]\((.*?)\)', r'<font color="#0284C7"><u>\1</u></font>', p_text)
        story.append(Paragraph(p_text, body_style))

    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"🎉 PDF berhasil dibuat di: {OUTPUT_PDF}")

if __name__ == "__main__":
    build_pdf()
