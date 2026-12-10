---
name: gecis-notlari
description: "Use when the user asks to save, update, or inspect production deployment ('canlı geçiş') scripts, Stored Procedures (with old SP backup for Diff), SQL Agent Jobs, CLI commands, config/env changes, or manual release steps in the local Geçiş Notları desktop app via the gecis-notlari MCP server. Trigger on explicit requests like 'geçiş notlarına ekle', 'canlı geçişe kaydet', '/gecis-notlari', 'bunu geçiş notuna yaz', or 'bu repoda canlıya geçecek ne var'."
---

# Geçiş Notları — Canlı Geçiş Kayıt & Takip Skill'i

Bu skill, başka bir repoda çalışırken canlı geçiş (*production release*) sırasında manuel çalıştırılacak scriptleri ve adımları **Geçiş Notları** masaüstü uygulamasına (`gecis-notlari` MCP sunucusu üzerinden) eksiksiz kaydetmek ve sorgulamak için kullanılır.

## Temel Kurallar

1. **Yalnızca istendiğinde kaydet:** Kullanıcı açıkça geçiş notlarına eklemeni, güncellemeni veya listelemeni istediğinde MCP araçlarını çağır. Ara taslak denemelerde uygulamayı kirletme.
2. **Kullanıcının `.sql` dosya alışkanlığını bozma:** Veritabanı/SP/Job işi için çalışma klasörüne `.sql` dosyası yazman gerekiyorsa (veya zaten yazdıysan) o `.sql` dosyasını normal şekilde klasörde oluştur/koru; **ek olarak** `add_release_note` ile Geçiş Notları uygulamasına da kaydet (`scriptFilePath` vererek doğrudan dosyadan okutabilir ya da `scriptContent` geçebilirsin).
3. **Stored Procedure (`sp`) Altın Kuralı — Eski Yedek + Diff:**
   - Bir Stored Procedure güncelliyorsan (`kind: "sp"`):
     - Kullanıcının sohbette önceden paylaştığı **eski/mevcut canlı SP kodunu** (veya git/dosyadaki önceki halini) mutlaka **`rollbackContent`** (veya `rollbackFilePath`) alanına koy.
     - Kendi ürettiğin **yeni SP kodunu** **`scriptContent`** (veya `scriptFilePath`) alanına koy.
     - Böylece kullanıcı Geçiş Notları uygulamasını açtığında hem eski SP yedeği saklanmış olur hem de **Karşılaştır (VS Code Side-by-Side Diff)** sekmesi anında hazır görünür.
   - Eğer kullanıcının eski SP kodunu hiç paylaşmadıysa yeni SP'yi yine kaydet, tek satırda *"Eski SP'yi atarsan Karşılaştır (Diff) için yedek alanına da ekleyebilirim"* diye not düş.
4. **Aynı Görevde Revize Gelirse Kopya Açma:**
   - Aynı sohbette daha önce eklediğin bir SP veya script üzerinde düzeltme yapıldığında, yeni not oluşturmak yerine önceki kaydın `noteId` değeriyle **`update_release_note`** çağır.
   - `rollbackContent` alanını göndermezsen eski SP yedeği otomatik korunur; yalnızca değişen `scriptContent` / `scriptFilePath` alanını güncelle.

## Adım Adım Kayıt Akışı

1. **Bağlamı topla:**
   - Çalışılan repo adını belirle (git kök klasör adı veya aktif workspace adı).
   - Git içindeysen aktif branch adını al (`git branch --show-current`).
   - `gecis-notlari` MCP sunucusunda `list_repositories` ve `list_target_databases` çağır; mevcut repo veya hedef DB ismi varsa tutarlı şekilde aynı adı kullan.
2. **Alanları doğru eşleştir:**
   - **`kind`:**
     - `sp` — Stored Procedure oluşturma / güncelleme (`CREATE OR ALTER PROCEDURE` vb.)
     - `sql_job` — SQL Server Agent Job (`sp_add_job`, schedule vb.) veya zamanlanmış DB görevi
     - `sql` — Tablo/kolon DDL, indeks, veri güncelleme (`UPDATE`/`INSERT`/`DELETE`), migration scripti
     - `cli` — Bash, PowerShell, `kubectl`, `redis-cli`, `dotnet` vb. terminal komutları
     - `config` — `appsettings.json`, environment variable, Kubernetes secret, feature flag
     - `manual` — Panelden Hangfire/cron açma, servis restart vb. düz kontrol adımları
   - **`targetDb`:**
     - Kullanıcı farklı bir DB/ortam belirtmediyse varsayılan **`MSSQL`** kullan.
     - PostgreSQL için `PostgreSQL` (veya mevcut `PG-*` etiketi), Redis için `Redis`, config işleri için `Uygulama / Config` seç.
   - **`phase`:**
     - `pre` — Yeni kod canlıya çıkmadan **önce** çalışması zorunlu işler (yeni kolon/tablo/indeks, yeni kodun çağırdığı SP değişiklikleri, enum/statü veri hazırlığı).
     - `during` — Yayın anında yapılan `appsettings` / env / secret değişiklikleri.
     - `post` — Yeni kod ayağa kalktıktan **sonra** çalışacak işler (SQL Agent Job kurulumu, Redis cache temizliği, DLQ replay, eski veri/tablo temizliği, Hangfire job açma).
   - **Güvenlik (`isDestructive` & `warningNote`):**
     - `DELETE`, `TRUNCATE`, `DROP`, geniş kapsamlı `UPDATE`, tablo kilitleyebilecek DDL veya idempotent olmayan işlemlerde `isDestructive: true` yap ve kısa, net bir Türkçe `warningNote` yaz (örn. *"Önce SELECT ile satır sayısını doğrula; transaction içinde çalıştır"*).
3. **Kaydet ve Kısa Onay Ver:**
   - `add_release_note` (veya revize ise `update_release_note`) çağır.
   - Kullanıcıya kısa, net bir Türkçe özet dön:
     - Repo adı, Hedef DB, Aşama (`PRE`/`DEPLOY`/`POST`), Tür (`SP`/`SQL`/`JOB`...), başlık
     - Varsa: *"Eski SP yedeği kaydedildi — uygulamada Karşılaştır (Diff) hazır."*

## Sorgulama Akışı

- Kullanıcı *"bu repoda canlıya geçecek ne var?"* veya *"bekleyen geçiş notlarımı listele"* dediğinde `list_release_notes` (`status: "active"`) çağır ve `PRE → DEPLOY → POST` sırasıyla özetle.
- Kullanıcı *"bugün çıkacak repoların geçiş listesini çıkar"* dediğinde `get_release_checklist` çağır.
