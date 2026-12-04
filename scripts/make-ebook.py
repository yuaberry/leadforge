#!/usr/bin/env python3
"""
Gera um e-book em PDF (sem bibliotecas externas) — infoproduto autoral
do LeadForge: "Guia do Jovem Empreendedor Digital".

PDF válido com WinAnsiEncoding (acentos latinos), fonte Helvetica base-14,
múltiplas páginas A4. Estrutura mínima do formato PDF montada à mão.
"""
from __future__ import annotations

import textwrap
from pathlib import Path

PAGE_W, PAGE_H = 595.28, 841.89  # A4 em pontos
MARGIN = 56.0
FONT_SIZE = 11.0
LEADING = 16.0
MAX_CHARS = 88


def esc(text: str) -> str:
    """Escapa parênteses/barras e converte para WinAnsi (latin-1)."""
    return (
        text.replace("\\", "\\\\")
        .replace("(", "\\(")
        .replace(")", "\\)")
    )


def wrap_paragraph(text: str, width: int = MAX_CHARS) -> list[str]:
    lines: list[str] = []
    for paragraph in text.split("\n"):
        if not paragraph.strip():
            lines.append("")
            continue
        lines.extend(textwrap.wrap(paragraph, width=width) or [""])
    return lines


def page_stream(lines: list[str]) -> bytes:
    """Monta o content stream de uma página com texto posicionado."""
    y = PAGE_H - MARGIN - 60
    parts = ["BT", f"/F1 {FONT_SIZE} Tf", f"{LEADING} TL", f"1 0 0 1 {MARGIN} {y:.2f} Tm"]
    for line in lines:
        parts.append(f"({esc(line)}) Tj")
        parts.append("T*")
    parts.append("ET")
    return "\n".join(parts).encode("cp1252", errors="replace")


def build_pdf(pages: list[list[str]], title: str) -> bytes:
    objects: list[bytes] = []

    def add(obj: bytes) -> int:
        objects.append(obj)
        return len(objects)

    font_regular = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
    font_bold = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")

    page_obj_ids: list[int] = []
    content_ids: list[int] = []
    for lines in pages:
        stream = page_stream(lines)
        content_id = add(
            f"<< /Length {len(stream)} >>\nstream\n".encode("latin-1")
            + stream
            + b"\nendstream"
        )
        content_ids.append(content_id)
        page_obj_ids.append(-1)  # placeholder

    pages_id = len(objects) + len(pages) + 1

    for i, content_id in enumerate(content_ids):
        page_obj = (
            f"<< /Type /Page /Parent {pages_id} 0 R "
            f"/MediaBox [0 0 {PAGE_W:.2f} {PAGE_H:.2f}] "
            f"/Resources << /Font << /F1 {font_regular} 0 R /F2 {font_bold} 0 R >> >> "
            f"/Contents {content_id} 0 R >>"
        ).encode("latin-1")
        page_obj_ids[i] = add(page_obj)

    kids = " ".join(f"{pid} 0 R" for pid in page_obj_ids)
    pages_obj = f"<< /Type /Pages /Kids [{kids}] /Count {len(page_obj_ids)} >>".encode("latin-1")
    actual_pages_id = add(pages_obj)
    assert actual_pages_id == pages_id

    catalog_id = add(f"<< /Type /Catalog /Pages {pages_id} 0 R >>".encode("latin-1"))
    info_id = add(f"<< /Title ({esc(title)}) /Author (LeadForge) /Creator (LeadForge) >>".encode("latin-1"))

    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for i, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n".encode("latin-1") + obj + b"\nendobj\n"

    xref_pos = len(out)
    out += f"xref\n0 {len(objects)+1}\n".encode("latin-1")
    out += b"0000000000 65535 f \n"
    for off in offsets[1:]:
        out += f"{off:010d} 00000 n \n".encode("latin-1")
    out += (
        f"trailer\n<< /Size {len(objects)+1} /Root {catalog_id} 0 R /Info {info_id} 0 R >>\n"
        f"startxref\n{xref_pos}\n%%EOF"
    ).encode("latin-1")
    return bytes(out)


# ---------------------------------------------------------------------------
# CONTEÚDO DO E-BOOK
# ---------------------------------------------------------------------------

TITLE = "Guia do Jovem Empreendedor Digital"
SUBTITLE = "Primeiros passos para vender online com ética, método e constância"

CHAPTERS: list[tuple[str, str]] = [
    (
        "Capa",
        f"{TITLE}\n\n{SUBTITLE}\n\nEdição 2026 · Material autoral criado para o LeadForge.\n\n"
        "Este e-book é um guia prático para quem está começando do zero e quer\n"
        "construir uma fonte de renda digital de forma legal e sustentável.",
    ),
    (
        "1. Mentalidade: começar pequeno, pensar grande",
        "A maioria das pessoas que vende bem hoje começou com um único produto e\n"
        "uma única oferta. Você não precisa de uma empresa grande para começar —\n"
        "precisa de um problema real para resolver e de alguém disposto a pagar\n"
        "pela solução.\n\n"
        "Três princípios que mudam o jogo:\n"
        "  • Comece antes de se sentir pronto. A clareza vem da ação, não da espera.\n"
        "  • Foque em um nicho só. Quanto mais específico, mais fácil vender.\n"
        "  • Constância vence intensidade. Um pouco todo dia supera um pico por mês.\n\n"
        "Se você é jovem, isso é uma vantagem: você tem tempo para aprender,\n"
        "errar barato e construir algo duradouro.",
    ),
    (
        "2. Escolhendo o que vender (infoprodutos)",
        "Infoproduto é um produto digital: e-book, curso, mentoria, template,\n"
        "planilha, ferramenta. O custo de produção é uma vez só, e a venda se\n"
        "repete sem estoque.\n\n"
        "Como escolher o seu:\n"
        "  1. Liste 3 coisas que você sabe fazer melhor que a média.\n"
        "  2. Liste 3 problemas que as pessoas ao seu redor sempre reclamam.\n"
        "  3. Cruze as duas listas: a interseção é o seu infoproduto.\n\n"
        "Exemplos reais: um guia de organização para estudantes, um pack de\n"
        "templates de currículo, um mini-curso de edição de vídeo no celular,\n"
        "uma planilha de controle financeiro para autônomos.\n\n"
        "Regra de ouro: resolva um problema específico de uma pessoa específica.",
    ),
    (
        "3. Vendendo de forma legal (inclusive sendo menor)",
        "Este capítulo é importante e ninguém te conta direito.\n\n"
        "Plataformas de pagamento (Kiwify, Kirvano, Hotmart e similares) exigem\n"
        "maioridade por obrigação legal e antifraude. Não existe atalho seguro\n"
        "para isso — e criar conta com dados falsos pode bloquear sua conta e\n"
        "reter seu dinheiro.\n\n"
        "O caminho correto se você tem menos de 18 anos:\n"
        "  • Converse com um responsável legal (pai, mãe ou tutor). A conta fica\n"
        "    no nome dele(a), que administra a operação com você.\n"
        "  • Formalize o combinado por escrito: quem opera, quem recebe, como\n"
        "    o dinheiro é dividido. Isso evita conflitos depois.\n"
        "  • Quando fizer 18, migre para a sua própria conta com histórico limpo.\n\n"
        "Ser menor não te impede de aprender, produzir e vender. Te obriga a\n"
        "fazer do jeito certo — e isso é uma vantagem competitiva.",
    ),
    (
        "4. Sua primeira oferta (preço e página)",
        "Preço não é chute. Ele comunica valor e posiciona o produto.\n\n"
        "Um modelo simples para começar:\n"
        "  • Produto de entrada (R$ 19–47): resolve um problema pequeno e rápido.\n"
        "  • Produto principal (R$ 97–297): a transformação completa do nicho.\n"
        "  • Oferta de maior valor (R$ 497+): mentoria ou acompanhamento.\n\n"
        "Sua página de vendas precisa responder, nesta ordem:\n"
        "  1. Para quem é isso? (o público exato)\n"
        "  2. Que problema resolve? (a dor real)\n"
        "  3. O que a pessoa recebe? (o conteúdo entregue)\n"
        "  4. Por que confiar em você? (prova, amostra, garantia)\n"
        "  5. O que fazer agora? (um único botão de compra claro)\n\n"
        "Simplicidade vende mais que sofisticação. Uma página clara supera uma\n"
        "página bonita e confusa.",
    ),
    (
        "5. Divulgação: conseguir os primeiros clientes",
        "Você não precisa de milhares de seguidores para vender. Precisa das\n"
        "pessoas certas ouvindo a mensagem certa.\n\n"
        "Canais que funcionam no começo:\n"
        "  • Conteúdo curto e útil (Reels, TikTok, Shorts) mostrando um resultado.\n"
        "  • Prova social: prints de antes/depois, depoimentos reais, amostras.\n"
        "  • Conversa direta: responda dúvidas no direct sem empurrar venda.\n"
        "  • Comunidades do seu nicho (com valor primeiro, oferta depois).\n\n"
        "O erro mais comum é divulgar para todo mundo. Escolha um canal, fale\n"
        "com um público, e repita o que funciona.\n\n"
        "Lembrete: consistência por 90 dias ensina mais que qualquer curso.",
    ),
    (
        "6. Medindo o que funciona (números simples)",
        "Quem mede, melhora. Sem números, você está adivinhando.\n\n"
        "Acompanhe semanalmente:\n"
        "  • Visitas na página de vendas (quantas pessoas chegaram).\n"
        "  • Vendas aprovadas (quantas compraram).\n"
        "  • Taxa de conversão = vendas ÷ visitas × 100.\n"
        "  • Ticket médio = receita ÷ número de vendas.\n"
        "  • Reembolsos e o motivo de cada um.\n\n"
        "Exemplo: 500 visitas e 10 vendas = 2% de conversão. Melhorar a oferta\n"
        "ou a página para chegar a 4% dobra sua receita sem mais tráfego.\n\n"
        "Pequenas melhorias semanais, medidas, viram um negócio de verdade.",
    ),
    (
        "7. Constância e próximos passos",
        "Você não precisa acertar de primeira. Precisa continuar.\n\n"
        "Plano de 30 dias para começar:\n"
        "  Semana 1: escolha o nicho e o problema que vai resolver.\n"
        "  Semana 2: produza a primeira versão do infoproduto.\n"
        "  Semana 3: monte a página de vendas e o checkout.\n"
        "  Semana 4: divulgue todos os dias e meça os números.\n\n"
        "Depois disso, o ciclo é o mesmo: melhorar a oferta, divulgar, medir,\n"
        "ajustar. É assim que se constrói renda digital de verdade — com método,\n"
        "não com sorte.\n\n"
        "Boa jornada. O LeadForge existe para te ajudar em cada etapa.",
    ),
]


def main() -> None:
    pages: list[list[str]] = []
    for heading, text in CHAPTERS:
        lines = [heading.upper() if heading == "Capa" else heading, ""]
        lines.extend(wrap_paragraph(text))
        pages.append(lines)

    pdf = build_pdf(pages, TITLE)
    out = Path("/home/llinux/leadforge/public/ebook-jovem-empreendedor-digital.pdf")
    out.write_bytes(pdf)
    print(f"OK: {out} ({len(pdf)} bytes, {len(pages)} páginas)")


if __name__ == "__main__":
    main()
