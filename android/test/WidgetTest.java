package kz.nummaza.app;

/** Логика виджета без телефона: разбор уведомлений, вычет новых трат, смена дня. Запускает run.sh. */
public class WidgetTest {
    static int bad = 0;
    static void eq(Object got, Object want, String name) {
        boolean ok = String.valueOf(want).equals(String.valueOf(got).replace('\u00a0', ' '));
        if (!ok) bad++;
        System.out.println((ok ? "  ✓ " : "  ✗ ") + name + (ok ? "" : ": " + got + " ≠ " + want));
    }
    public static void main(String[] a) throws Exception {
        // «ожидаемая трата \t заголовок \t текст» — посчитано NZ.parsePush в run.sh
        for (String l : java.nio.file.Files.readAllLines(java.nio.file.Paths.get(a[0]))) {
            String[] p = l.split("\t", -1);
            eq(BankParse.spend(p[1], p[2]), p[0], "как в parser.js: " + p[2]);
        }
        long now = System.currentTimeMillis();
        String today = WidgetData.day(now), tomorrow = WidgetData.day(now + 86400000L);
        String raw = "{\"label\":\"L\",\"value\":\"x\",\"sub\":\"S\",\"day\":\"" + today + "\",\"safe\":9000,\"spent\":3500,\"next\":8000,\"nextDay\":\"" + tomorrow + "\",\"open\":\"Open\",\"segs\":[{\"c\":\"#3E9B4F\",\"v\":3500,\"n\":\"Продукты\"}]}";
        String pend = WidgetData.withPending(WidgetData.withPending("", now, 2500), now + 1000, 2500);
        eq(pend.split("\n").length, 1, "повтор уведомления не считается дважды");
        eq(WidgetData.withPending(pend, now + 200000, 2500).split("\n").length, 2, "вторая такая же покупка через 3 минуты считается");
        WidgetData d = WidgetData.compute(raw, pend, today);
        eq(d.value, "6 500 ₸", "новая покупка вычтена из остатка");
        eq(d.spent, "6 000 ₸", "и добавлена к тратам дня");
        eq(d.segs.size(), 2, "в диаграмме появился сектор «новое»");
        eq(d.left, 52, "осталось 6 500 из 12 500 — полоса 52 %");
        d = WidgetData.compute(raw, "", tomorrow);
        eq(d.value + "|" + d.spent + "|" + d.segs.size(), "8 000 ₸|0 ₸|0", "новый день: свежий лимит и пустая диаграмма");
        d = WidgetData.compute(raw, "", WidgetData.day(now + 3 * 86400000L));
        eq(d.left, -1, "данные устарели: полоса скрыта");
        eq(d.value + "|" + d.sub, "—|Open", "данные устарели: сумма не выдумывается");
        eq(WidgetData.compute("{\"value\":\"5 ₸\",\"sub\":\"s\"}", "", today).value, "5 ₸", "старый формат данных");
        eq(WidgetData.compute("", "", today).value, "—", "нет данных");
        if (bad > 0) System.exit(1);
    }
}
