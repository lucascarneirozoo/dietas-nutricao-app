# Gera a planilha padrão de alimentos (planilha-alimentos.xlsx), sem macros. Precisa de: pip install xlsxwriter
# Uso: python3 ferramentas/planilha_alimentos.py linhas.json planilha-alimentos.xlsx
# linhas.json vem do próprio app, com o Banco aberto, no console do navegador: JSON.stringify(Alimentos.paraPlanilha())
import json, sys, xlsxwriter
from xlsxwriter.utility import xl_rowcol_to_cell as cel, xl_col_to_name as letra
L = json.load(open(sys.argv[1], encoding='utf8')); N = 10
wb = xlsxwriter.Workbook(sys.argv[2]); wb.set_properties({'title': 'Planilha padrão de alimentos'})
VERDE, OLIVA, CLARO, LINHA = '#30582F', '#767E45', '#EEF0E1', '#DADDD0'
F = lambda **k: wb.add_format({'font_name': 'Calibri', 'font_size': 11, 'valign': 'vcenter', **k})
tit, sub = F(bold=1, font_size=16, font_color=VERDE), F(font_color='#5F6459', text_wrap=1)
cab = F(bold=1, font_color='white', bg_color=VERDE, align='center', border=1, border_color=LINHA); cabE = F(bold=1, font_color='white', bg_color=VERDE)
rot, rotF = F(border=1, border_color=LINHA), F(bold=1, border=1, border_color=LINHA); sec = F(bold=1, font_color='white', bg_color=OLIVA)
# Tudo em formato de texto: o Excel guarda o que foi escrito (12%, 12.000, 12,5), e quem interpreta é o app.
ent = F(num_format='@', locked=0, border=1, border_color=LINHA, bg_color='#FFFFFF', align='right'); entL = F(num_format='@', locked=0, border=1, border_color=LINHA, bg_color='#FFFFFF', text_wrap=1)
uni = F(locked=0, border=1, border_color=LINHA, bg_color=CLARO, align='center', font_color='#5F6459')

def folha(ws, n, exemplo=None):
    ws.hide_gridlines(2); ws.set_column(0, 0, 40); r = 0
    for k in range(n): ws.set_column(1 + 2 * k, 1 + 2 * k, 20); ws.set_column(2 + 2 * k, 2 + 2 * k, 9)
    if exemplo is None:
        ws.write(0, 0, 'Alimentos novos', tit); ws.set_row(0, 26); ws.merge_range(1, 0, 1, 8, 'Um alimento por coluna. Copie os valores como estão no rótulo e confira a unidade ao lado. O que o rótulo não traz fica em branco.', sub); ws.set_row(1, 20); r = 3
    ws.write(r, 0, 'Alimento', cabE)
    for k in range(n): ws.merge_range(r, 1 + 2 * k, r, 2 + 2 * k, 'Exemplo' if exemplo is not None else str(k + 1), cab)
    topo = r; r += 1; pos = {}
    for c in L['campos']:
        pos[c['k']] = r; ws.write(r, 0, c['t'], rotF); ws.set_row(r, 32 if c['k'] in ('nome', 'fonte') else 20)
        for k in range(n):
            v = (exemplo or {}).get(c['k'], c.get('padrao', '')); ws.merge_range(r, 1 + 2 * k, r, 2 + 2 * k, v, entL)
            if c.get('lista'):
                src = '=Listas!$A$1:$A$%d' % len(L['grupos']) if c['k'] == 'grupo' else c['lista']
                ws.data_validation(r, 1 + 2 * k, r, 1 + 2 * k, {'validate': 'list', 'source': src, 'error_title': 'Escolha da lista', 'error_message': 'Escolha uma das opções da lista.'})
        r += 1
    for s in L['partes']:
        if exemplo is not None and s['t'] not in ('Níveis de garantia', 'Vitaminas'): continue
        ws.merge_range(r, 0, r, 2 * n, s['t'], sec); r += 1
        for i in s['l']:
            if exemplo is not None and i['c'] not in exemplo['v'] and s['t'] == 'Vitaminas': continue
            ws.write(r, 0, i['t'], rot)
            for k in range(n):
                b = cel(pos['base'], 1 + 2 * k, row_abs=True); v, u = (exemplo or {'v': {}})['v'].get(i['c'], ('', None)); ws.write_string(r, 1 + 2 * k, v, ent) if v else ws.write_blank(r, 1 + 2 * k, None, ent)
                if u: ws.write_string(r, 2 + 2 * k, u, uni)
                elif i['kg'] == i['cem']: ws.write_string(r, 2 + 2 * k, i['kg'], uni)
                else: ws.write_formula(r, 2 + 2 * k, '=IF(%s="1 kg","%s","%s")' % (b, i['kg'], i['cem']), uni, i['kg'])
                ws.data_validation(r, 2 + 2 * k, r, 2 + 2 * k, {'validate': 'list', 'source': i['un'], 'error_title': 'Unidade', 'error_message': 'Escolha uma das unidades da lista.'})
            r += 1
    ws.ignore_errors({'number_stored_as_text': 'B1:%s%d' % (letra(2 * n), r), 'formula_unlocked': 'B1:%s%d' % (letra(2 * n), r), 'formula_differs': 'B1:%s%d' % (letra(2 * n), r)})
    ws.protect('', {'format_columns': True, 'format_rows': True, 'select_locked_cells': True}) # sem senha: só evita apagar os nomes sem querer
    return topo, pos, r

a = wb.add_worksheet('Alimentos'); topo, pos, r = folha(a, N); a.freeze_panes(pos['nome'] + 1, 1); a.set_landscape(); a.set_paper(9); a.fit_to_pages(1, 0); a.set_selection(pos['nome'], 1, pos['nome'], 1)
b = wb.add_worksheet('Como preencher'); b.hide_gridlines(2); b.set_column(0, 0, 110); b.write(0, 0, 'Como preencher', tit); b.set_row(0, 26)
for k, t in enumerate(['1. Na aba Alimentos, use uma coluna para cada alimento. São até %d por planilha.' % N,
    '2. Escreva o nome com a marca, escolha a categoria e diga se os valores do rótulo são para 1 kg, para 100 g ou para uma porção. Na porção, escreva quantos gramas ela tem.',
    '3. Copie os níveis de garantia como estão no rótulo. Do cálcio, use o mínimo.',
    '4. Confira a unidade ao lado de cada valor. Se for outra, escolha na lista. Não precisa converter: o sistema converte.',
    '5. Umidade, proteína, gordura e matéria mineral são obrigatórias (em óleos, só umidade e gordura). Em ração e volumoso, a fibra bruta também. Em volumoso, o FDA é importante para os ruminantes.',
    '6. Em suplemento só de minerais e vitaminas, escolha Não em "Conta energia?". Aí só a umidade é obrigatória.',
    '7. O que o rótulo não traz fica em branco. Não escreva zero.',
    '8. Salve e envie no app, em Alimentos novos, Enviar a planilha preenchida. O app mostra o que falta antes de enviar.',
    'O valor é da matéria natural, o produto como ele é. Só marque Sim em "Valores na matéria seca?" quando for um laudo de laboratório que diga isso.']): b.write(2 + k, 0, t, F(text_wrap=1)); b.set_row(2 + k, 34)
folha(wb.add_worksheet('Exemplo'), 1, L['exemplo'])
g = wb.add_worksheet('Listas'); [g.write(k, 0, t) for k, t in enumerate(L['grupos'])]; g.hide()
a.activate(); wb.close()
