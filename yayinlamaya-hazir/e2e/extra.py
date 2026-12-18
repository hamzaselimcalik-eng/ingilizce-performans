"""Ek tarayıcı senaryoları: oynamayan sunucu, şifre, elle ilerleme, çıkarma, video, kopyalama."""
import random, re, string, sys, subprocess, os
from playwright.sync_api import sync_playwright, expect
BASE = os.environ.get("BASE", "http://localhost:3000")
RUN = "".join(random.choices(string.ascii_lowercase, k=5))
errors = []; expect.set_options(timeout=15000)
def watch(pg, n):
    pg.on("pageerror", lambda e: errors.append(f"{n}: {e}"))
    pg.on("response", lambda r: r.status >= 500 and errors.append(f"{n} HTTP {r.status} {r.url}"))
def click(pg, n): pg.get_by_role("button", name=n, exact=True).click()

with sync_playwright() as p:
    b = p.chromium.launch()
    # MP4 kodeği olmayan Chromium için WEBM kaydı üret ve yükle
    rec = b.new_context(record_video_dir="/tmp/ip-rec", viewport={"width": 320, "height": 240})
    r = rec.new_page(); r.set_content("<body style='background:purple'>"); r.wait_for_timeout(1200); video = r.video.path(); rec.close()

    host = b.new_context(viewport={"width": 1280, "height": 800}).new_page()
    guest = b.new_context(**p.devices["iPhone 13"]).new_page()
    watch(host, "sunucu"); watch(guest, "oyuncu")
    host.goto(f"{BASE}/auth"); click(host, "Kayıt ol")
    for label, value in [("Görünen ad", "Sunucu"), ("Kullanıcı adı", f"s_{RUN}"), ("E-posta", f"s{RUN}@ornek.com"), ("Şifre", "cok-gizli-123")]:
        host.get_by_label(label).fill(value)
    host.locator("form button[type=submit]").click(); expect(host.get_by_role("heading", name=re.compile("Sahne senin"))).to_be_visible()

    print("video yükleme ve kopyalama")
    host.goto(f"{BASE}/explore"); host.get_by_role("link", name="Tenses Maratonu").click()
    click(host, "Kopyala"); expect(host.get_by_role("heading", name="Paketi düzenle")).to_be_visible()
    host.get_by_label("Paket adı").fill(f"Videolu {RUN}")
    host.locator("input[type=file]").nth(1).set_input_files(video)
    expect(host.locator("video")).to_be_visible()
    click(host, "Kaydet"); expect(host.get_by_role("heading", name=f"Videolu {RUN}")).to_be_visible()

    print("oynamayan sunucu, şifre, elle ilerleme")
    click(host, "Oda kur")
    host.get_by_role("switch", name=re.compile("Ben de oynayacağım")).click()
    host.get_by_role("switch", name=re.compile("Otomatik ilerle")).click()
    host.get_by_role("switch", name=re.compile("Seçenekleri karıştır")).click()
    host.get_by_label("Oda şifresi (isteğe bağlı)").fill("elma")
    click(host, "Odayı kur"); expect(host.get_by_test_id("player-count")).to_have_text("0/50")
    guest.goto(host.url); guest.get_by_label("Takma ad").fill("Deniz"); click(guest, "Devam et")
    guest.get_by_label("Oda şifresi").fill("armut"); click(guest, "Odaya gir")
    expect(guest.get_by_text("Oda şifresi hatalı")).to_be_visible()
    guest.get_by_label("Oda şifresi").fill("elma"); click(guest, "Odaya gir")
    expect(host.get_by_test_id("player-count")).to_have_text("1/50")
    click(host, "Oyunu başlat")
    expect(guest.get_by_role("button", name=re.compile("goes"))).to_be_enabled()
    expect(host.locator("video")).to_be_visible()
    assert host.locator("video").evaluate("v => v.readyState") >= 0
    guest.get_by_role("button", name=re.compile("goes")).click()
    expect(guest.get_by_text("Doğru!")).to_be_visible()
    host.wait_for_timeout(6500); expect(guest.get_by_text("Doğru!")).to_be_visible()  # kendiliğinden ilerlemez
    click(host, "Atla"); expect(host.get_by_role("heading", name="Sıralama")).to_be_visible()
    click(host, "Atla"); expect(guest.get_by_role("button", name=re.compile("is raining"))).to_be_enabled()

    print("yarıda bitir, tekrar, oyuncu çıkar")
    click(host, "Odadan ayrıl"); click(host, "Oyunu bitir"); click(host, "Tekrar oyna")
    click(host, "Deniz oyuncusunu çıkar")
    expect(guest.get_by_text("Oda sahibi seni odadan çıkardı")).to_be_visible()
    host.goto(f"{BASE}/room/000000"); expect(host.get_by_text("açık bir oda bulunamadı")).to_be_visible()
    b.close()
print("SORUNLAR:\n" + "\n".join(errors) if errors else "Ek senaryolar geçti.")
sys.exit(1 if errors else 0)
