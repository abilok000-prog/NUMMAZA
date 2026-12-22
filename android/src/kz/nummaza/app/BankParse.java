package kz.nummaza.app;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Сумма траты из уведомления банка — для виджета, пока приложение закрыто.
 * Упрощённая копия NZ.parsePush (app/js/parser.js); точную операцию с категорией добавляет веб-приложение.
 * Совпадение правил проверяет android/test/WidgetTest.java.
 */
final class BankParse {
    private static final int F = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;
    private static final String SP = "[\\s\\u00a0\\u202f\\u2009]";
    private static final Pattern SKIP = Pattern.compile("одноразов|код\\s*(подтвержд|для|:)|растау\\s*коды|verification\\s*code|\\botp\\b|отклонен|отклонён|не\\s*прош|недостаточно|қабылданбады|declined|insufficient", F);
    private static final Pattern BALANCE = Pattern.compile("(доступно|остаток|баланс|қолжетімді|қалдық|available|balance)[:\\s]*[\\d\\s\\u00a0\\u202f.,]+" + SP + "*(₸|KZT|тг\\.?)?", F);
    private static final Pattern AMT = Pattern.compile("([+\\-\\u2212]?)" + SP + "*((?:\\d{1,3}(?:" + SP + "\\d{3})+|\\d+)(?:[.,]\\d{1,2})?)" + SP + "*(?:₸|KZT|тг\\.?|тенге|теңге)", F);
    private static final Pattern REFUND = Pattern.compile("возврат|қайтар|refund", F);
    private static final Pattern OWN = Pattern.compile("депозит|между\\s*своими|со\\s*своего|на\\s*свой|own\\s*account", F);
    private static final Pattern IN = Pattern.compile("зачисл|поступ|получен|пополнен|вам\\s*перев|сізге|түсті|кіріс|толықтыр|received|credited|incoming|top-?up", F);
    private static final Pattern OP = Pattern.compile("(Покупка|Покупки|Сатып\\s+алу|Оплата|Платеж|Платёж|Төлем|Purchase)|(Перевод|Аударым|Пополнение|Толықтыру|Снятие|Снятия|Ақша\\s+алу|Ақшаны\\s+шешу|Разное|Әртүрлі|Transfer|Top-up|Withdrawal)", F);

    private BankParse() {}

    /** Сколько потрачено (в тенге) или 0, если это не трата */
    static long spend(String title, String text) {
        String full = ((title == null ? "" : title) + ". " + (text == null ? "" : text)).replaceAll("[\\s\\u00a0\\u202f\\u2009]+", " ").trim();
        if (SKIP.matcher(full).find()) return 0;
        String body = BALANCE.matcher(full).replaceAll(" ");
        Matcher m = AMT.matcher(body);
        if (!m.find() || "+".equals(m.group(1)) || REFUND.matcher(body).find() || OWN.matcher(body).find()) return 0;
        Matcher op = OP.matcher(body);
        boolean buy = op.find() && op.group(1) != null;
        if (!buy && IN.matcher(body).find()) return 0;
        try {
            return -Math.round(-Double.parseDouble(m.group(2).replace(" ", "").replace(',', '.'))); // округление как в JS
        } catch (NumberFormatException e) {
            return 0;
        }
    }
}
