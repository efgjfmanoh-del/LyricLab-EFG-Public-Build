package com.lyriclab.efg;

final class LegacyDocReader {
    static String read(byte[] bytes) throws java.io.IOException {
        if(bytes == null || bytes.length > 10 * 1024 * 1024) throw new java.io.IOException("Documento excede o limite");
                    try (org.apache.poi.hwpf.HWPFDocument doc = new org.apache.poi.hwpf.HWPFDocument(new java.io.ByteArrayInputStream(bytes))) {
                        if (doc.getPicturesTable().getAllPictures().size() > 0 || doc.getFootnoteRange().numParagraphs() > 0 && !doc.getFootnoteRange().text().trim().isEmpty() || doc.getEndnoteRange().numParagraphs() > 0 && !doc.getEndnoteRange().text().trim().isEmpty()) throw new java.io.IOException("Estrutura complexa não suportada");
                        org.apache.poi.hwpf.usermodel.Range range = doc.getRange();
                        for (int i = 0; i < range.numParagraphs(); i++) {
                            if (range.getParagraph(i).isInTable()) throw new java.io.IOException("Tabelas não suportadas");
                        }
                        String body = range.text().replace('\r', '\n').replace('\u000b', '\n');
                        for (int i = 0; i < body.length(); i++) {
                            char c = body.charAt(i);
                            if (c < 32 && c != 10 && c != 9) throw new java.io.IOException("Estrutura de texto não suportada");
                        }
                        if (body.trim().isEmpty() || body.length() > 2000000) throw new java.io.IOException("Texto vazio ou muito grande");
                        return body;
                    }
    }
}
