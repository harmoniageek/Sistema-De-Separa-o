import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface OSItem {
  id: string;
  rua: string;
  predio: string;
  apartamento: string;
  codigo: string;
  descricao: string;
  emb: string;
  qtCaixa: number;
  qtAvul: number;
  separado: boolean;
  caixasSeparadas: boolean[];
  fotoProduto?: string;
}

export interface OSData {
  id: string;
  data: string;
  itens: OSItem[];
  status: 'pendente' | 'em_progresso' | 'concluido';
}

export async function extractOSData(fileData: string, mimeType: string): Promise<OSItem[]> {
  const model = "gemini-3.1-flash-lite-preview";
  
  const prompt = `Analise esta imagem de uma Ordem de Separação (OS) de um centro de distribuição e extraia a tabela de produtos com precisão máxima.
  
  REGRAS DE EXTRAÇÃO:
  1. Localize a tabela principal de itens.
  2. Identifique as colunas mesmo que os nomes variem levemente:
     - Rua: pode estar como "Rua", "R", "Local".
     - Prédio: pode estar como "Pred", "P", "Prédio".
     - Apartamento: pode estar como "Apt", "A", "Apartamento", "Niv".
     - Código: pode estar como "Código", "Cod", "CODIGO".
     - Descrição: pode estar como "Descrição", "Produto", "Desc", "DESCRICAO PRODUTO".
     - EMB: Unidade de embalagem.
     - QT. Caixa: Quantidade de caixas (QT.CX, Qtd Cx).
     - QT. Avul: Quantidade avulsa (QT.AVUL, Qtd Av).

  3. Se uma linha parecer incompleta mas fizer parte da tabela, tente inferir os dados ou ignore se for apenas ruído.
  4. Retorne um array JSON de objetos.
  
  ESTRUTURA JSON:
  rua (string), predio (string), apartamento (string), codigo (string), descricao (string), emb (string), qtCaixa (number), qtAvul (number).
  
  Ignore cabeçalhos de página, logos e rodapés. Foque 100% na lista de produtos.`;

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        parts: [
          { text: prompt },
          { inlineData: { data: fileData.split(',')[1], mimeType } }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            rua: { type: Type.STRING },
            predio: { type: Type.STRING },
            apartamento: { type: Type.STRING },
            codigo: { type: Type.STRING },
            descricao: { type: Type.STRING },
            emb: { type: Type.STRING },
            qtCaixa: { type: Type.NUMBER },
            qtAvul: { type: Type.NUMBER },
          },
          required: ["rua", "predio", "apartamento", "codigo", "descricao", "emb", "qtCaixa", "qtAvul"]
        }
      }
    }
  });

  try {
    const rawData = JSON.parse(response.text || "[]");
    return rawData.map((item: any, index: number) => ({
      ...item,
      id: crypto.randomUUID(),
      separado: false,
      caixasSeparadas: new Array(item.qtCaixa || 0).fill(false)
    }));
  } catch (e) {
    console.error("Erro ao processar JSON do Gemini", e);
    return [];
  }
}
