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
  
  const prompt = `Analise esta imagem de uma Ordem de Separação (OS) e extraia a tabela de produtos.
  Identifique as colunas: Rua, Prédio (Pred), Apartamento (Apt), Código do produto (CODIGO), Descrição do produto (DESCRICAO PRODUTO), EMB, QT. Caixa (QT.CX) e QT. Avul (QT.AVUL).
  
  Retorne um array JSON de objetos com as seguintes chaves:
  rua (string), predio (string), apartamento (string), codigo (string), descricao (string), emb (string), qtCaixa (number), qtAvul (number).
  
  Ignore cabeçalhos e rodapés. Foque apenas nos itens da lista.`;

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
