package main

import (
	"archive/zip"
	"bytes"
	"cmp"
	"encoding/base64"
	"encoding/csv"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net/url"
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

func demo() Bank {
	b := Bank{Name: "Разминка для компании"}
	for _, row := range [][]string{
		{"Кино", "Как называется награда Американской киноакадемии?", "Оскар", "Какой прибор нужен, чтобы оживить фотографии на экране в кинозале?", "Кинопроектор", "Как зовут режиссёра фильма «Начало»?", "Кристофер Нолан", "В каком городе вручают «Золотую пальмовую ветвь»?", "В Каннах", "Как называют человека, который ищет места для съёмок фильма?", "Локейшн-менеджер, или скаут"},
		{"Музыка", "Сколько струн у классической гитары?", "Шесть", "Какой инструмент даёт оркестру ноту ля для настройки?", "Гобой", "Как называют пение без инструментального сопровождения?", "А капелла", "Какой композитор написал балет «Щелкунчик»?", "Пётр Чайковский", "Что в музыке означает обозначение pp?", "Пианиссимо, очень тихо"},
		{"Вокруг света", "В какой стране находится Пизанская башня?", "В Италии", "Какой океан самый большой по площади?", "Тихий", "В каком городе находится музей Прадо?", "В Мадриде", "Какой пролив разделяет Азию и Северную Америку?", "Берингов пролив", "Какая страна со всех сторон окружает Лесото?", "ЮАР"},
		{"Космос", "Как называют естественный спутник Земли?", "Луна", "Какая планета ближе всего к Солнцу?", "Меркурий", "Какая планета вращается почти лёжа на боку?", "Уран", "На какой планете находится вулкан Олимп?", "На Марсе", "Как называется крупнейший спутник Сатурна?", "Титан"},
		{"Мир животных", "Кто строит плотины на реках?", "Бобр", "Какое животное умеет менять цвет и двигать глазами независимо друг от друга?", "Хамелеон", "У какого головоногого восемь рук и три сердца?", "У осьминога", "Какая птица способна долго лететь задом наперёд?", "Колибри", "Как называется единственный вид ящериц, обитающий на острове Комодо и достигающий трёх метров в длину?", "Комодский варан"},
	} {
		for i := 1; i < len(row); i += 2 {
			b.Questions = append(b.Questions, Question{"Раунд 1", row[0], (i + 1) * 50, row[i], row[i+1], ""})
		}
	}
	return b
}

var mediaRE = regexp.MustCompile(`^data:(video/(mp4|webm|quicktime|x-m4v)|image/(png|jpeg|webp|gif)|audio/(mpeg|mp3|wav|x-wav|ogg|mp4|aac|x-m4a|webm|flac));base64,`)

func (b *Bank) validate() error {
	if len(b.Questions) < 1 || len(b.Questions) > 1000 {
		return errors.New("Нужно от 1 до 1000 вопросов")
	}
	if strings.TrimSpace(b.Name) == "" {
		b.Name = "Моя игра"
	}
	rounds := map[string]int{}
	for i := range b.Questions {
		q := &b.Questions[i]
		q.Round = cmp.Or(strings.TrimSpace(q.Round), "Раунд 1")
		q.Topic = strings.TrimSpace(q.Topic)
		if _, ok := rounds[q.Round]; !ok {
			rounds[q.Round] = len(rounds)
		}
		if q.Topic == "" || q.Points < 1 || q.Points > 100000 || strings.TrimSpace(q.Answer) == "" || (strings.TrimSpace(q.Text) == "" && q.Media == "") {
			return fmt.Errorf("Проверьте тему, стоимость, вопрос и ответ в строке %d", i+1)
		}
		if q.Media != "" && !mediaRE.MatchString(q.Media) {
			return fmt.Errorf("Неподдерживаемый медиафайл в строке %d", i+1)
		}
	}
	slices.SortStableFunc(b.Questions, func(a, b Question) int { return rounds[a.Round] - rounds[b.Round] })
	return nil
}
func parseBank(reader io.Reader, file string) (Bank, string, error) {
	data, e := io.ReadAll(reader)
	if e != nil {
		return Bank{}, "", errors.New("Файл слишком большой или повреждён")
	}
	data = bytes.TrimPrefix(data, []byte{239, 187, 191})
	b := Bank{Name: strings.TrimSuffix(file, path.Ext(file))}
	warning := ""
	switch strings.ToLower(path.Ext(file)) {
	case ".siq", ".zip":
		return siq(data)
	case ".json":
		if json.Unmarshal(data, &b) != nil && json.Unmarshal(data, &b.Questions) != nil {
			return Bank{}, "", errors.New("Проверьте формат JSON")
		}
	case ".csv", ".tsv":
		line, _, _ := strings.Cut(string(data), "\n")
		d := ','
		for _, c := range []rune{';', '\t'} {
			if strings.Count(line, string(c)) > strings.Count(line, string(d)) {
				d = c
			}
		}
		csvr := csv.NewReader(bytes.NewReader(data))
		csvr.Comma = d
		csvr.TrimLeadingSpace = true
		rows, e := csvr.ReadAll()
		if e != nil || len(rows) == 0 || len(rows[0]) < 4 {
			return b, "", errors.New("Нужны столбцы Тема, Баллы, Вопрос, Ответ")
		}
		for i, row := range rows {
			if i == 0 && (strings.EqualFold(row[2], "вопрос") || strings.EqualFold(row[2], "question")) {
				continue
			}
			pts, _ := strconv.Atoi(strings.TrimSpace(row[1]))
			round := "Раунд 1"
			if len(row) > 4 {
				round = row[4]
			}
			b.Questions = append(b.Questions, Question{round, row[0], pts, row[2], row[3], ""})
		}
	default:
		return b, "", errors.New("Выберите SIQ, JSON, CSV или TXT")
	}
	if len(b.Questions) == 0 || len(b.Questions) > 1000 {
		return b, "", errors.New("Нужно от 1 до 1000 вопросов")
	}
	if e = b.validate(); e != nil {
		warning = e.Error()
	}
	return b, warning, nil
}

type item struct {
	Kind  string `xml:"type,attr"`
	Value string `xml:",chardata"`
}
type pack struct {
	Name   string `xml:"name,attr"`
	Rounds []struct {
		Name   string `xml:"name,attr"`
		Themes []struct {
			Name      string `xml:"name,attr"`
			Questions []struct {
				Price  int    `xml:"price,attr"`
				Atoms  []item `xml:"scenario>atom"`
				Params []struct {
					Name  string `xml:"name,attr"`
					Items []item `xml:"item"`
				} `xml:"params>param"`
				Answers []string `xml:"right>answer"`
			} `xml:"questions>question"`
		} `xml:"themes>theme"`
	} `xml:"rounds>round"`
}

func unpack(f *zip.File, max int64) ([]byte, error) {
	if f == nil || f.UncompressedSize64 > uint64(max) {
		return nil, errors.New("Файл отсутствует или слишком большой")
	}
	s, e := f.Open()
	if e != nil {
		return nil, e
	}
	defer s.Close()
	return io.ReadAll(io.LimitReader(s, max+1))
}
func filename(n string) string {
	s, e := url.PathUnescape(n)
	if e == nil {
		n = s
	}
	return strings.ToLower(path.Base(strings.ReplaceAll(n, "\\", "/")))
}
func siq(data []byte) (Bank, string, error) {
	var b Bank
	var p pack
	invalid := errors.New("В пакете SIQ не найден корректный content.xml")
	z, e := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if e != nil {
		return b, "", invalid
	}
	files := map[string]*zip.File{}
	for _, f := range z.File {
		files[filename(f.Name)] = f
	}
	doc, e := unpack(files["content.xml"], 8<<20)
	if e != nil || xml.Unmarshal(doc, &p) != nil {
		return b, "", invalid
	}
	b.Name = p.Name
	budget := int64(84 << 20)
	missing := 0
	kinds := map[string]string{
		".mp4": "video/mp4", ".m4v": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime",
		".aac": "audio/aac", ".flac": "audio/flac", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".png": "image/png", ".jpeg": "image/jpeg", ".jpg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
	}
	for i, r := range p.Rounds {
		for _, t := range r.Themes {
			for j, q := range t.Questions {
				a := Question{Round: cmp.Or(r.Name, fmt.Sprintf("Раунд %d", i+1)), Topic: t.Name, Points: q.Price, Answer: strings.Join(q.Answers, " / ")}
				if a.Points <= 0 {
					a.Points = (j + 1) * 100
				}
				items := q.Atoms
				for _, v := range q.Params {
					if v.Name == "question" {
						items = v.Items
					}
				}
				for _, v := range items {
					if v.Kind == "marker" {
						break
					}
					if v.Kind == "" || v.Kind == "text" || v.Kind == "say" {
						a.Text = strings.TrimSpace(a.Text + "\n" + v.Value)
						continue
					}
					name := filename(strings.TrimPrefix(strings.TrimSpace(v.Value), "@"))
					kind := kinds[path.Ext(name)]
					if kind == "" || a.Media != "" {
						missing++
						continue
					}
					media, e := unpack(files[name], budget)
					if e != nil {
						missing++
						continue
					}
					budget -= int64(len(media))
					a.Media = "data:" + kind + ";base64," + base64.StdEncoding.EncodeToString(media)
				}
				b.Questions = append(b.Questions, a)
				if len(b.Questions) > 1000 {
					return Bank{}, "", errors.New("Слишком много вопросов, максимум 1000")
				}
			}
		}
	}
	if len(b.Questions) == 0 {
		return b, "", invalid
	}
	warning := "Особые вопросы играются как обычные. Проверьте стоимость и ответы."
	if missing > 0 {
		warning += fmt.Sprintf(" Не удалось добавить вложений: %d. На один вопрос можно загрузить одну картинку, аудиозапись или видео.", missing)
	}
	return b, warning, nil
}
