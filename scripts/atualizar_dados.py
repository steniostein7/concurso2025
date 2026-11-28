"""
Atualiza o arquivo data/dados.json do site de Consulta Pública SEE-MG (ProfessorMG)
a partir de Classificados_Com_Escolas.csv e, opcionalmente, enriquece automaticamente
a coluna "cidade" (Município) de cada escola usando o cadastro oficial de endereços
das escolas da SEE-MG no Portal de Dados Abertos de Minas Gerais (dados.mg.gov.br).

Uso no Windows (na raiz da pasta do site):
    pip install pandas requests
    python scripts/atualizar_dados.py Classificados_Com_Escolas.csv

Se preferir baixar manualmente a planilha de endereços das escolas da SEE-MG em CSV,
basta colocá-la na pasta scripts/ com o nome "escolas_enderecos.csv".
"""

import json
import re
import sys
import unicodedata
from datetime import date
from pathlib import Path

import pandas as pd
import requests

RAIZ = Path(__file__).resolve().parent.parent
SAIDA_JSON = RAIZ / "data" / "dados.json"
CACHE_ESCOLAS = RAIZ / "scripts" / "escolas_enderecos.csv"

CKAN_SEARCH_URLS = [
    "https://dados.mg.gov.br/api/3/action/package_search?q=organization:secretaria-de-estado-de-educacao-de-minas-gerais+enderecos",
    "https://dados.mg.gov.br/api/3/action/package_search?q=enderecos+escolas+estaduais",
]
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
}


def normalizar(texto: str) -> str:
    if pd.isna(texto):
        return ""
    s = unicodedata.normalize("NFKD", str(texto))
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = s.upper()
    s = re.sub(r"[^A-Z0-9\s]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def normalizar_escola_chave(nome: str) -> str:
    """Padroniza abreviações comuns entre folha de pagamento e cadastro de escolas."""
    s = normalizar(nome)
    # Remove prefixos de tipo de escola para melhorar o casamento
    s = re.sub(r"^(ESCOLA ESTADUAL|E E|EE)\s+", "", s)
    substituicoes = {
        r"\bPROFA\b": "PROFESSORA",
        r"\bPROF\b": "PROFESSOR",
        r"\bPRES\b": "PRESIDENTE",
        r"\bDR\b": "DOUTOR",
        r"\bDRA\b": "DOUTORA",
        r"\bPE\b": "PADRE",
        r"\bMONS\b": "MONSENHOR",
        r"\bDEP\b": "DEPUTADO",
        r"\bGOV\b": "GOVERNADOR",
        r"\bCEL\b": "CORONEL",
        r"\bGEN\b": "GENERAL",
        r"\bTEN\b": "TENENTE",
        r"\bMAJ\b": "MAJOR",
        r"\bCAP\b": "CAPITAO",
        r"\bSTA\b": "SANTA",
        r"\bSTO\b": "SANTO",
        r"\bN SRA\b": "NOSSA SENHORA",
        r"\bSRA\b": "SENHORA",
    }
    for padrao, rep in substituicoes.items():
        s = re.sub(padrao, rep, s)
    return re.sub(r"\s+", " ", s).strip()


def clean_val(v) -> str:
    s = str(v).strip()
    return "" if s in ("-", "nan", "None") else s


def baixar_cadastro_escolas() -> Path | None:
    if CACHE_ESCOLAS.exists() and CACHE_ESCOLAS.stat().st_size > 50_000:
        print(f"[INFO] Usando cache local de endereços de escolas: {CACHE_ESCOLAS.name}")
        return CACHE_ESCOLAS

    print("[INFO] Buscando cadastro oficial de endereços de escolas da SEE-MG no dados.mg.gov.br...")
    for api_url in CKAN_SEARCH_URLS:
        try:
            r = requests.get(api_url, headers=HEADERS, timeout=25)
            r.raise_for_status()
            results = r.json().get("result", {}).get("results", [])
            for pkg in results:
                for res in pkg.get("resources", []):
                    fmt = str(res.get("format", "")).upper()
                    url = res.get("url", "")
                    if "CSV" in fmt or url.lower().endswith(".csv"):
                        print(f"   -> Baixando: {res.get('name', url)}")
                        with requests.get(url, headers=HEADERS, stream=True, timeout=60) as dl:
                            dl.raise_for_status()
                            with open(CACHE_ESCOLAS, "wb") as f:
                                for chunk in dl.iter_content(chunk_size=1024 * 256):
                                    if chunk:
                                        f.write(chunk)
                        if CACHE_ESCOLAS.stat().st_size > 50_000:
                            print("   -> Cadastro de escolas salvo com sucesso!")
                            return CACHE_ESCOLAS
        except Exception as e:
            print(f"   [AVISO] Tentativa falhou ({e})")
    return None


def carregar_mapa_cidades(caminho_escolas: Path | None):
    """Retorna dois dicionários: (sre_norm, escola_norm) -> municipio e escola_norm -> municipio (se único)."""
    por_sre_escola = {}
    por_escola_temp = {}

    if not caminho_escolas or not caminho_escolas.exists():
        return por_sre_escola, {}

    # Detecta separador e encoding
    sep, enc = ";", "utf-8-sig"
    for e in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            with open(caminho_escolas, "r", encoding=e) as f:
                linha = f.readline()
            sep = ";" if linha.count(";") >= linha.count(",") else ","
            enc = e
            break
        except UnicodeDecodeError:
            continue

    df_esc = pd.read_csv(caminho_escolas, sep=sep, encoding=enc, dtype=str, on_bad_lines="skip").fillna("")
    cols = {normalizar(c): c for c in df_esc.columns}

    col_escola = next((orig for k, orig in cols.items() if "ESCOLA" in k and ("NOME" in k or k == "ESCOLA")), None)
    col_mun = next((orig for k, orig in cols.items() if "MUNICIPIO" in k or "CIDADE" in k), None)
    col_sre = next((orig for k, orig in cols.items() if "SRE" in k or "SUPERINTENDENCIA" in k), None)

    if not col_escola or not col_mun:
        print(f"[AVISO] Colunas esperadas (escola/municipio) não encontradas em {caminho_escolas.name}: {list(df_esc.columns)}")
        return por_sre_escola, {}

    for _, row in df_esc.iterrows():
        esc_k = normalizar_escola_chave(row[col_escola])
        mun = clean_val(row[col_mun]).upper()
        sre_k = normalizar(row[col_sre]) if col_sre else ""
        if not esc_k or not mun:
            continue
        if sre_k:
            # Remove prefixo "SRE " se houver
            sre_k = re.sub(r"^SRE\s+", "", sre_k).strip()
            por_sre_escola[(sre_k, esc_k)] = mun
        por_escola_temp.setdefault(esc_k, set()).add(mun)

    # Só usa fallback sem SRE quando o nome da escola é único em todo o estado
    por_escola_unico = {k: next(iter(v)) for k, v in por_escola_temp.items() if len(v) == 1}
    print(f"[INFO] Mapa de cidades carregado: {len(por_sre_escola)} pares (SRE+Escola), {len(por_escola_unico)} escolas únicas.")
    return por_sre_escola, por_escola_unico


def descobrir_cidade(escola: str, sre: str, por_sre_escola: dict, por_escola_unico: dict) -> str:
    if not escola:
        return ""
    sre_k = normalizar(sre)
    esc_k = normalizar_escola_chave(escola)

    if (sre_k, esc_k) in por_sre_escola:
        return por_sre_escola[(sre_k, esc_k)]
    if esc_k in por_escola_unico:
        return por_escola_unico[esc_k]

    # Se a unidade for a própria sede da SRE (ex.: "17ª S R E - JANUARIA - PORTE II")
    if "S R E" in normalizar(escola) or "SRE" in normalizar(escola):
        if sre_k and not sre_k.startswith("METROPOLITANA") and sre_k != "UNIDADE CENTRAL":
            return sre.strip().upper()
        if sre_k.startswith("METROPOLITANA") or sre_k == "UNIDADE CENTRAL":
            return "BELO HORIZONTE"
    return ""


def main():
    csv_entrada = Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ / "Classificados_Com_Escolas.csv"
    if not csv_entrada.exists():
        print(f"[ERRO] Arquivo '{csv_entrada}' não encontrado.")
        print("Passe o caminho do CSV como argumento: python scripts/atualizar_dados.py Classificados_Com_Escolas.csv")
        sys.exit(1)

    caminho_escolas = baixar_cadastro_escolas()
    por_sre_escola, por_escola_unico = carregar_mapa_cidades(caminho_escolas)

    df = pd.read_csv(csv_entrada, sep=";", encoding="utf-8-sig", dtype=str).fillna("")

    registros = []
    meses_ref = set()
    escolas_unicas = set()
    sres_unicas = set()
    com_escola = 0
    exonerados = 0
    com_cidade = 0

    for _, r in df.iterrows():
        nome = clean_val(r.get("Nome do Classificado", ""))
        area = clean_val(r.get("Area de Conhecimento", ""))
        carreira = clean_val(r.get("Carreira", ""))
        sre = clean_val(r.get("Lote de Vaga", ""))
        classif_raw = clean_val(r.get("Classificacao do Candidato", ""))
        classif = int(classif_raw) if classif_raw.isdigit() else classif_raw

        dn = clean_val(r.get("Data da Nomeacao", ""))
        dp = clean_val(r.get("Data da Posse", ""))
        de = clean_val(r.get("Data do Exercicio", ""))
        dx = clean_val(r.get("Data da Exoneracao", ""))

        escola = clean_val(r.get("Escola_Exercicio", ""))
        todas_raw = clean_val(r.get("Todas_Unidades_Encontradas", ""))
        outras = []
        if todas_raw:
            partes = [p.strip() for p in todas_raw.split("|") if p.strip()]
            outras = [p for p in partes if p != escola]

        ch = clean_val(r.get("Carga_Horaria", ""))
        mf = clean_val(r.get("Mes_Folha_Referencia", ""))

        # Se o próprio CSV já tiver coluna Cidade/Municipio, usa; senão busca no mapa oficial
        cidade = clean_val(r.get("Cidade", r.get("Municipio", "")))
        if not cidade:
            cidade = descobrir_cidade(escola, sre, por_sre_escola, por_escola_unico)

        if dx:
            st = "EXONERADO"
            exonerados += 1
        elif escola:
            st = "LOCALIZADO"
        else:
            st = "AGUARDANDO_FOLHA"

        if escola:
            com_escola += 1
            escolas_unicas.add(escola)
        if sre:
            sres_unicas.add(sre)
        if mf:
            meses_ref.add(mf)
        if cidade:
            com_cidade += 1

        # LGPD: CPF e MASP são descartados intencionalmente
        registros.append({
            "n": nome,
            "a": area,
            "c": carreira,
            "s": sre,
            "cl": classif,
            "dn": dn,
            "dp": dp,
            "de": de,
            "dx": dx,
            "e": escola,
            "ou": outras,
            "ci": cidade,
            "ch": ch,
            "mf": mf,
            "st": st,
        })

    registros.sort(key=lambda x: x["n"])

    payload = {
        "meta": {
            "atualizado_em": date.today().isoformat(),
            "mes_folha_mais_recente": max(meses_ref) if meses_ref else "",
            "total_registros": len(registros),
            "com_escola": com_escola,
            "sem_escola": len(registros) - com_escola,
            "exonerados": exonerados,
            "total_sres": len(sres_unicas),
            "total_escolas": len(escolas_unicas),
            "cidades_enriquecidas": com_cidade,
            "fonte": "Concurso Público SEPLAG/SEE-MG (Edital nº 01/2025) e Portal de Dados Abertos de Minas Gerais (dados.mg.gov.br)",
        },
        "registros": registros,
    }

    SAIDA_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(SAIDA_JSON, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    print(f"[OK] {SAIDA_JSON} atualizado com {len(registros)} registros ({com_cidade} com cidade preenchida).")


if __name__ == "__main__":
    main()
