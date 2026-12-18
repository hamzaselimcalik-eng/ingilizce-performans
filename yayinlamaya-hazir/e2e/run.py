"""Tarayıcı testleri: çalışan sunucuya karşı gerçek tıklamalarla. `python3 e2e/run.py`"""
import base64, os, random, re, string, sys
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get("BASE", "http://localhost:3000")
SHOTS = os.environ.get("SHOTS", "e2e/shots"); os.makedirs(SHOTS, exist_ok=True)
RUN = "".join(random.choices(string.ascii_lowercase, k=5))
errors = []
expect.set_options(timeout=15000)

def watch(page, name):
    page.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    page.on("console", lambda m: m.type == "error" and errors.append(f"{name} console: {m.text} {m.location.get('url','')}"))
    page.on("response", lambda r: r.status >= 400 and errors.append(f"{name} HTTP {r.status} {r.url}"))

def shot(page, name, full=False):
    page.wait_for_timeout(900)
    page.screenshot(path=f"{SHOTS}/{name}.png", full_page=full)

def no_overflow(page, where):
    w = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    if w > 1: errors.append(f"yatay taşma {w}px: {where}")

def click(page, name):
    page.get_by_role("button", name=name, exact=True).click()

with sync_playwright() as p:
    b = p.chromium.launch()
    host_ctx = b.new_context(viewport={"width": 1366, "height": 850}, locale="tr-TR")
    phone_ctx = b.new_context(**p.devices["iPhone 13"], locale="tr-TR")
    host, phone = host_ctx.new_page(), phone_ctx.new_page()
    watch(host, "masaüstü"); watch(phone, "mobil")

    host.goto(BASE); expect(host.get_by_role("heading", name="Popüler paketler")).to_be_visible()
    shot(host, "01-ana-menu")
    phone.goto(BASE); shot(phone, "02-ana-menu-mobil"); no_overflow(phone, "ana mobil")

    print("kayıt")
    host.goto(f"{BASE}/auth"); click(host, "Kayıt ol")
    host.get_by_label("Görünen ad").fill("Elif"); host.get_by_label("Kullanıcı adı").fill(f"elif_{RUN}")
    host.get_by_label("E-posta").fill(f"{RUN}@ornek.com"); host.get_by_label("Şifre").fill("cok-gizli-123")
    host.locator("form button[type=submit]").click()
    expect(host.get_by_role("heading", name=re.compile("Sahne senin"))).to_be_visible()

    print("editör")
    host.goto(f"{BASE}/create")
    host.get_by_label("Paket adı").fill(f"Hayvanlar {RUN}")
    host.get_by_label("Açıklama", exact=True).first.fill("Hayvan isimleri")
    def fill_question(text, opts):
        host.get_by_label("Soru metni").fill(text)
        for i, o in enumerate(opts): host.get_by_label(f"Seçenek {i+1}", exact=True).fill(o)
    fill_question("“Fox” ne demektir?", ["Tilki", "Kurt", "Ayı", "Sincap"])
    png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
    host.locator("input[type=file]").first.set_input_files({"name": "a.png", "mimeType": "image/png", "buffer": png})
    expect(host.get_by_role("button", name="Medyayı kaldır")).to_be_visible()
    click(host, "Medyayı kaldır")
    host.get_by_label("Video bağlantısı").fill("")
    click(host, "Soru ekle"); fill_question("“Owl” hangisidir?", ["Baykuş", "Kartal", "Serçe", "Karga"])
    click(host, "+ Seçenek ekle"); host.get_by_label("Seçenek 5", exact=True).fill("Martı")
    click(host, "Seçenek 5 sil")
    # sürükleyerek sıralama: ikinci soruyu en üste taşı
    grips = host.get_by_title("Sürükleyerek sırala")
    a, bb = grips.nth(0).bounding_box(), grips.nth(1).bounding_box()
    host.mouse.move(bb["x"] + 8, bb["y"] + 8); host.mouse.down()
    for step in range(1, 16):
        host.mouse.move(a["x"] + 8, bb["y"] + 8 - (bb["y"] - a["y"] + 30) * step / 15); host.wait_for_timeout(30)
    host.mouse.up()
    expect(host.get_by_role("button", name=re.compile(r"^1\. “Owl”"))).to_be_visible()
    shot(host, "03-editor", full=True)
    click(host, "Önizle"); shot(host, "04-onizleme"); click(host, "Kapat")
    click(host, "Kaydet")
    expect(host.get_by_role("heading", name=f"Hayvanlar {RUN}")).to_be_visible()
    quiz_url = host.url
    host.reload(); expect(host.get_by_role("listitem").first).to_contain_text("Owl")

    print("klasik oyun")
    host.goto(f"{BASE}/play")
    host.get_by_placeholder("Paket ara…").fill("Tenses"); host.get_by_role("button", name=re.compile("Tenses Maratonu")).click()
    host.get_by_role("switch", name=re.compile("Herkese açık oda")).click()
    shot(host, "05-oyna", full=True)
    click(host, "Odayı kur")
    expect(host).to_have_url(re.compile(r"/room/\d{6}")); code = host.url.split("/")[-1]
    phone.goto(f"{BASE}/join")
    phone.get_by_role("button", name=re.compile("Tenses")).first.click()
    phone.get_by_label("Takma ad").fill("Mert"); click(phone, "Devam et")
    expect(phone.get_by_text("Oda sahibinin başlatması")).to_be_visible()
    expect(host.get_by_test_id("player-count")).to_have_text("2/50")
    click(phone, "Tepki fire")
    shot(host, "06-lobi"); shot(phone, "07-lobi-mobil"); no_overflow(phone, "lobi mobil")
    click(host, "Oyunu başlat")
    expect(host.get_by_role("button", name=re.compile("goes"))).to_be_enabled()
    shot(host, "08-soru"); shot(phone, "09-soru-mobil"); no_overflow(phone, "soru mobil")
    # yeniden bağlanma: telefon sayfayı yenilesin
    phone.reload(); expect(phone.get_by_role("button", name=re.compile("goes"))).to_be_enabled()
    host.get_by_role("button", name=re.compile("goes")).click()
    phone.get_by_role("button", name=re.compile("going")).click()
    expect(host.get_by_text("Doğru!")).to_be_visible(); expect(phone.get_by_text("Yanlış", exact=True)).to_be_visible()
    shot(host, "10-dogru"); shot(phone, "11-yanlis-mobil")
    expect(host.get_by_role("heading", name="Sıralama")).to_be_visible(); shot(host, "12-siralama")
    click(host, "Odadan ayrıl"); click(host, "Oyunu bitir")
    expect(host.get_by_role("heading", name=re.compile("şampiyon"))).to_be_visible()
    host.wait_for_timeout(2500); shot(host, "13-final", full=True); shot(phone, "14-final-mobil", full=True); no_overflow(phone, "final mobil")
    click(host, "Tekrar oyna"); expect(phone.get_by_text("Oda sahibinin başlatması")).to_be_visible()
    click(host, "Odadan ayrıl"); click(host, "Odayı kapat")
    expect(phone.get_by_text("Oda sahibi odayı kapattı")).to_be_visible()

    def start(mode, pack="Tenses", guest=True, **kw):
        host.goto(f"{BASE}/play?mode={mode}")
        host.get_by_role("button", name=re.compile(pack)).first.click()
        click(host, "Odayı kur"); expect(host).to_have_url(re.compile(r"/room/\d{6}"))
        expect(host.get_by_test_id("player-count")).to_be_visible()
        if guest:
            phone.goto(host.url); expect(phone.get_by_text("Oda sahibinin başlatması")).to_be_visible()
            expect(host.get_by_test_id("player-count")).to_have_text("2/50")
        click(host, "Oyunu başlat")
    def finish():
        click(host, "Odadan ayrıl"); click(host, "Oyunu bitir")
        expect(host.get_by_role("button", name="Tekrar oyna")).to_be_visible()

    print("takım"); start("team")
    expect(host.get_by_role("button", name=re.compile("goes"))).to_be_enabled()
    host.get_by_role("button", name=re.compile("goes")).click(); phone.get_by_role("button", name=re.compile("goes")).click()
    expect(host.get_by_role("heading", name="Sıralama")).to_be_visible(); shot(host, "15-takim"); finish()

    print("eleme"); start("elimination")
    expect(host.get_by_role("button", name=re.compile("goes"))).to_be_enabled()
    host.get_by_role("button", name=re.compile("goes")).click(); phone.get_by_role("button", name=re.compile("going")).click()
    expect(phone.get_by_text("Elendin")).to_be_visible(); shot(phone, "16-eleme-mobil")
    expect(host.get_by_role("button", name="Tekrar oyna")).to_be_visible()

    print("hayatta kalma"); start("survival")
    expect(phone.get_by_role("button", name=re.compile("going"))).to_be_enabled()
    host.get_by_role("button", name=re.compile("goes")).click(); phone.get_by_role("button", name=re.compile("going")).click()
    expect(phone.get_by_label("2 can").first).to_be_visible(); shot(phone, "17-hayatta-mobil"); finish()

    print("zamana karşı"); start("race")
    expect(host.get_by_role("button", name=re.compile("goes"))).to_be_enabled()
    host.get_by_role("button", name=re.compile("goes")).click()
    expect(host.get_by_text("Soru 2/8")).to_be_visible()
    phone.get_by_role("button", name=re.compile("going")).click(); expect(phone.get_by_text("Dondun")).to_be_visible()
    shot(phone, "18-donma-mobil"); shot(host, "19-zamana-karsi"); finish()

    print("serbest"); start("free", guest=False)
    expect(host.get_by_role("button", name=re.compile("goes"))).to_be_enabled()
    host.get_by_role("button", name=re.compile("goes")).click(); expect(host.get_by_text("he/she/it")).to_be_visible()
    shot(host, "20-serbest"); click(host, "Sonraki soru"); expect(host.get_by_text("Soru 2/8")).to_be_visible(); finish()

    print("arkadaş"); start("friends")
    expect(host.get_by_role("button", name="50:50")).to_be_visible()
    click(host, "50:50"); click(host, "×2 Puan"); shot(host, "21-joker"); finish()

    print("diğer sayfalar")
    for path, heading, name in [("/stats", "İstatistikler", "22-istatistik"), ("/leaderboard", "Liderlik Tablosu", "23-liderlik"),
                                ("/explore", "Keşfet", "24-kesfet"), ("/library", "Soru Kütüphanem", "25-kutuphane"),
                                ("/profile", "Profil ve Ayarlar", "26-profil"), ("/join", "Oyunlara Katıl", "27-katil")]:
        for page, tag in [(host, ""), (phone, "-mobil")]:
            page.goto(BASE + path)
            if tag == "" or path not in ("/library", "/profile", "/stats"): expect(page.get_by_role("heading", name=heading).first).to_be_visible()
            shot(page, name + tag, full=True); no_overflow(page, path + tag)

    host.goto(f"{BASE}/profile"); click(host, "Rastgele"); click(host, "Profili kaydet"); expect(host.get_by_text("Profilin güncellendi")).to_be_visible()
    host.goto(f"{BASE}/explore"); host.get_by_role("button", name="Kaydet", exact=True).first.click(); expect(host.get_by_text("Kütüphanene kaydedildi")).to_be_visible()
    host.goto(f"{BASE}/library"); click(host, "Kaydettiklerim"); expect(host.get_by_role("article")).to_have_count(1)
    host.goto(quiz_url); click(host, "Sil"); click(host, "Kalıcı olarak sil"); expect(host.get_by_text("Paket silindi")).to_be_visible()
    host.goto(f"{BASE}/profile"); click(host, "Çıkış yap"); expect(host.get_by_role("link", name="Giriş yap / Kaydol")).to_be_visible()
    host.goto(f"{BASE}/auth"); host.get_by_label("Kullanıcı adı veya e-posta").fill(f"elif_{RUN}"); host.get_by_label("Şifre").fill("yanlis-sifre")
    host.locator("form button[type=submit]").click(); expect(host.get_by_text("şifre hatalı")).to_be_visible()
    phone.goto(BASE); phone.get_by_role("button", name="Menüyü aç").click(); shot(phone, "28-menu-mobil")
    b.close()

# Yanlış şifre denemesinin 401'i beklenen bir durumdur
real = [e for e in errors if not ("401" in e and ("auth/login" in e))]
print("SORUNLAR:" if real else "Tüm tarayıcı senaryoları geçti, konsol temiz.")
print("\n".join(real))
sys.exit(1 if real else 0)
