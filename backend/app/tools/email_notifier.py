"""
Email notification tool — sends a meal-logged summary via Gmail SMTP.

Required .env keys:
  SMTP_USER    your.gmail@gmail.com
  SMTP_PASS    16-char Google App Password  (not your account password)
  NOTIFY_TO    recipient email (defaults to SMTP_USER if omitted)

Google App Password:
  myaccount.google.com → Security → 2-Step Verification → App passwords
"""

import os
import smtplib
import ssl
from datetime import date
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

_HOST = "smtp.gmail.com"
_PORT = 587


def _bar(consumed: int, target: int, width: int = 10) -> tuple[str, int]:
    pct = round(consumed / target * 100) if target else 0
    filled = min(width, round(pct / (100 / width)))
    return "█" * filled + "░" * (width - filled), pct


def _build_html(profile: dict, new_meal: dict, new_id: str) -> tuple[str, str, str]:
    """Return (subject, plain_text, html_text)."""
    name    = profile.get("name", "User")
    targets = profile.get("targets", {})
    consumed = profile.get("consumed", {})
    meals   = profile.get("meals", [])
    today   = date.today().strftime("%B %d, %Y")

    t_cal, t_pro, t_car, t_fat = (
        targets.get("calories", 0),
        targets.get("protein",  0),
        targets.get("carbs",    0),
        targets.get("fat",      0),
    )
    c_cal, c_pro, c_car, c_fat = (
        consumed.get("calories", 0),
        consumed.get("protein",  0),
        consumed.get("carbs",    0),
        consumed.get("fat",      0),
    )
    r_cal = max(0, t_cal - c_cal)
    r_pro = max(0, t_pro - c_pro)
    r_car = max(0, t_car - c_car)
    r_fat = max(0, t_fat - c_fat)

    cal_bar, cal_pct = _bar(c_cal, t_cal)

    m_name = new_meal.get("name", "Meal")
    m_cal  = new_meal.get("calories", 0)
    subject = f"🍽️ Meal logged — {r_cal} kcal remaining today"

    # ── meal list ────────────────────────────────────────────────────────────
    rows_txt  = ""
    rows_html = ""
    for i, m in enumerate(meals, 1):
        flag  = " ← just added" if m.get("id") == new_id else ""
        flag_html = " <em style='color:#22c55e'>← just added</em>" if m.get("id") == new_id else ""
        rows_txt  += f"  {i}. {m.get('name','Meal')} — {m.get('calories',0)} kcal{flag}\n"
        rows_html += (
            f"<tr><td style='padding:5px 8px'>{i}.</td>"
            f"<td style='padding:5px 8px'>{m.get('name','Meal')}{flag_html}</td>"
            f"<td style='padding:5px 8px;text-align:right'>{m.get('calories',0)} kcal</td></tr>\n"
        )

    # ── plain text ───────────────────────────────────────────────────────────
    plain = f"""Food Assistant  ·  {today}  ·  {name}
{'─'*50}
Just logged: {m_name}  ({m_cal} kcal)

TODAY'S PROGRESS
  Calories   {c_cal:>5} / {t_cal} kcal  {cal_bar}  {cal_pct}%
  Protein    {c_pro:>5}g / {t_pro}g
  Carbs      {c_car:>5}g / {t_car}g
  Fat        {c_fat:>5}g / {t_fat}g

MEALS TODAY
{rows_txt}
REMAINING FOR TODAY
  {r_cal} kcal  ·  {r_pro}g protein  ·  {r_car}g carbs  ·  {r_fat}g fat
{'─'*50}
Food Assistant — automatic notification
"""

    # ── HTML ─────────────────────────────────────────────────────────────────
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  body{{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
       max-width:540px;margin:0 auto;background:#fff;color:#1a1a1a;padding:0 16px}}
  h2{{color:#2d6a4f;margin-bottom:2px}}
  .sub{{color:#888;font-size:13px;margin-bottom:20px}}
  .just{{background:#f0fdf4;border-left:4px solid #22c55e;
         padding:12px 16px;border-radius:4px;margin-bottom:20px}}
  table{{width:100%;border-collapse:collapse;margin-bottom:20px}}
  th{{text-align:left;font-size:11px;text-transform:uppercase;
      color:#999;padding:4px 8px}}
  td{{padding:6px 8px;border-bottom:1px solid #f0f0f0;font-size:14px}}
  .bar{{font-family:monospace;color:#22c55e}}
  .rem{{background:#f9fafb;border-radius:8px;padding:16px;margin-bottom:20px}}
  .rem h3{{margin:0 0 6px;font-size:14px;color:#555}}
  .remval{{font-size:22px;font-weight:700;color:#2d6a4f}}
  footer{{color:#bbb;font-size:11px;border-top:1px solid #eee;padding:14px 0}}
</style>
</head>
<body>
  <h2>Food Assistant</h2>
  <div class="sub">{today} &nbsp;·&nbsp; {name}</div>

  <div class="just">
    🍽️ <strong>Just logged:</strong> {m_name} &mdash; <strong>{m_cal} kcal</strong>
  </div>

  <h3 style="margin-bottom:8px">📊 Today's Progress</h3>
  <table>
    <tr><th>Nutrient</th><th>Consumed</th><th>Target</th><th>Progress</th></tr>
    <tr>
      <td>🔥 Calories</td>
      <td><strong>{c_cal}</strong> kcal</td>
      <td>{t_cal} kcal</td>
      <td><span class="bar">{cal_bar}</span> {cal_pct}%</td>
    </tr>
    <tr>
      <td>💪 Protein</td>
      <td><strong>{c_pro}g</strong></td>
      <td>{t_pro}g</td><td></td>
    </tr>
    <tr>
      <td>🌾 Carbs</td>
      <td><strong>{c_car}g</strong></td>
      <td>{t_car}g</td><td></td>
    </tr>
    <tr>
      <td>🥑 Fat</td>
      <td><strong>{c_fat}g</strong></td>
      <td>{t_fat}g</td><td></td>
    </tr>
  </table>

  <h3 style="margin-bottom:8px">🥗 Meals logged today</h3>
  <table>
    <tr><th>#</th><th>Meal</th><th style="text-align:right">Calories</th></tr>
    {rows_html}
  </table>

  <div class="rem">
    <h3>📈 Still to eat today</h3>
    <div class="remval">{r_cal} kcal</div>
    <div style="color:#555;font-size:13px;margin-top:4px">
      {r_pro}g protein &nbsp;·&nbsp; {r_car}g carbs &nbsp;·&nbsp; {r_fat}g fat
    </div>
  </div>

  <footer>Food Assistant &mdash; automatic notification on meal log</footer>
</body>
</html>"""

    return subject, plain, html


def send_meal_notification(profile: dict, meal: dict, meal_id: str = "") -> dict:
    """
    Send a meal-logged email notification.

    From:  SMTP_USER in .env  (the app's Gmail sender account)
    To:    profile["address"] (the user's registered email)
           Falls back to NOTIFY_TO env var, then SMTP_USER, if address is missing.

    Args:
        profile:  full user profile (consumed, targets, meals already updated
                  to include this meal)
        meal:     the meal that was just logged
        meal_id:  the id assigned to meal inside profile.meals (for the
                  "just added" marker); pass "" if not needed

    Returns:
        {"ok": True} or {"ok": False, "error": "<reason>"}
    """
    smtp_user  = os.getenv("SMTP_USER", "").strip()
    smtp_pass  = os.getenv("SMTP_PASS", "").strip()

    # Recipient: user's registered email → NOTIFY_TO fallback → sender itself
    user_email = profile.get("address", "").strip()
    notify_to  = user_email or os.getenv("NOTIFY_TO", "").strip() or smtp_user

    if not smtp_user or not smtp_pass:
        return {"ok": False, "error": "SMTP_USER or SMTP_PASS not configured in .env"}

    subject, plain, html = _build_html(profile, meal, meal_id)

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"]    = f"Food Assistant <{smtp_user}>"
    msg["To"]      = notify_to
    msg.attach(MIMEText(plain, "plain"))
    msg.attach(MIMEText(html,  "html"))

    try:
        ctx = ssl.create_default_context()
        with smtplib.SMTP(_HOST, _PORT) as conn:
            conn.ehlo()
            conn.starttls(context=ctx)
            conn.login(smtp_user, smtp_pass)
            conn.sendmail(smtp_user, notify_to, msg.as_string())
        print(f"[email] notification sent to {notify_to}")
        return {"ok": True}
    except Exception as exc:
        print(f"[email] ERROR — {exc}")
        return {"ok": False, "error": str(exc)}
