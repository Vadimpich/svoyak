package main

import (
	"archive/zip"
	"bytes"
	"strings"
	"testing"
)

func TestImport(t *testing.T) {
	for _, s := range []string{"<scenario><atom>Столица?</atom><atom type=\"marker\"/><atom>Секрет</atom></scenario>", "<params><param name=\"question\"><item>Столица?</item></param><param name=\"answer\"><item>Секрет</item></param></params>"} {
		var buf bytes.Buffer
		w := zip.NewWriter(&buf)
		f, _ := w.Create("content.xml")
		f.Write([]byte(`<package name="Игра"><rounds><round name="1"><themes><theme name="Тема"><questions><question price="200">` + s + `<right><answer>Москва</answer></right></question></questions></theme></themes></round></rounds></package>`))
		w.Close()
		b, _, e := parseBank(&buf, "quiz.siq")
		if e != nil || len(b.Questions) != 1 || b.Questions[0].Text != "Столица?" || b.Questions[0].Answer != "Москва" {
			t.Fatal(e, b)
		}
	}
	if _, _, e := parseBank(strings.NewReader("oops"), "a.siq"); e == nil {
		t.Fatal("broken zip")
	}
	b, _, e := parseBank(strings.NewReader("Тема;Баллы;Вопрос;Ответ\nКино;300;Кто?;Режиссёр"), "quiz.csv")
	if e != nil || b.Questions[0].Points != 300 {
		t.Fatal(e)
	}
}
