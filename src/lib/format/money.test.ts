import { describe, expect, it } from "vitest";
import { formatBRL, hasNoDigits, parseBRLToCents } from "./money";

describe("parseBRLToCents", () => {
  it("aceita o formato brasileiro, com e sem separador de milhar", () => {
    expect(parseBRLToCents("1.234,56")).toBe(123_456);
    expect(parseBRLToCents("R$ 143,00")).toBe(14_300);
    expect(parseBRLToCents("0,05")).toBe(5);
  });

  it("aceita ponto decimal", () => {
    expect(parseBRLToCents("1234.56")).toBe(123_456);
  });

  it("aceita prejuízo com menos ASCII, tipográfico ou à direita", () => {
    expect(parseBRLToCents("-57,92")).toBe(-5_792);
    expect(parseBRLToCents("−57,92")).toBe(-5_792); // U+2212, o "−" do placeholder
    expect(parseBRLToCents("–57,92")).toBe(-5_792); // travessão copiado de planilha
    expect(parseBRLToCents("57,92-")).toBe(-5_792); // relatório contábil
  });

  it("devolve null em vez de R$ 0,00 para texto inválido", () => {
    expect(parseBRLToCents("abc")).toBeNull();
    expect(parseBRLToCents("−")).toBeNull();
    expect(parseBRLToCents("")).toBeNull();
    expect(parseBRLToCents("1,2,3")).toBeNull();
    expect(parseBRLToCents("10,005")).toBeNull();
    expect(parseBRLToCents("R$")).toBeNull();
  });

  it("mantém o zero explícito como valor válido", () => {
    expect(parseBRLToCents("0")).toBe(0);
    expect(parseBRLToCents("0,00")).toBe(0);
    expect(formatBRL(0)).toBe("R$ 0,00");
  });
});

describe("hasNoDigits", () => {
  it("reconhece sinal ou separador sem número", () => {
    expect(hasNoDigits("−")).toBe(true);
    expect(hasNoDigits("- ")).toBe(true);
    expect(hasNoDigits("−,")).toBe(true);
  });

  it("não confunde texto com número nem campo vazio", () => {
    expect(hasNoDigits("")).toBe(false);
    expect(hasNoDigits("R$")).toBe(false);
    expect(hasNoDigits("abc")).toBe(false);
    expect(hasNoDigits("−57,92")).toBe(false);
    expect(hasNoDigits("0")).toBe(false);
  });
});
