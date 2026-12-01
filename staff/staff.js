/* Nashira staff area — bookings for admin and trainers.
   Talks to Supabase; every rule (who may change what, no double bookings, opening hours)
   is enforced by the database. This page only shows things nicely and explains refusals. */
(function () {
  "use strict";

  /* ---------- club settings (same as the public site, assets/js/app.js) ---------- */
  var CLUB = {
    courts: 6,
    open: 7 * 60,        // minutes from midnight
    close: 24 * 60,
    peakFrom: 17 * 60,   // evening price from 17:00
    priceDay: 900,       // ₺ per court-hour
    pricePeak: 1100,
    coachPerHour: 1100,
    tz: "Europe/Istanbul",
    offsetMin: 180       // Turkey is UTC+3 all year
  };
  var ROW = 26;          // px per half hour in the day grid (taller on phones, see phoneSize)
  var phoneSize = window.matchMedia("(max-width: 700px)");
  var DURATIONS = [30, 60, 90, 120, 150, 180, 240];

  /* ---------- texts ---------- */
  var T = {
    en: {
      locale: "en-GB", staffArea: "Staff area", notConnected: "Not connected to the booking database yet.",
      email: "Email", password: "Password", signIn: "Sign in", forgotHint: "Forgot your password? Ask the club admin to set a new one.",
      tabDay: "Day", tabMine: "My bookings", tabStaff: "Staff", changePassword: "Change my password", signOut: "Sign out",
      today: "Today", showCancelled: "Show cancelled", newBooking: "+ New booking",
      modeList: "List", modeGrid: "Grid", allFree: "All courts free", dayOver: "No more free times today.",
      freeCourts: function (c) { return "Free: " + (c.length === 1 ? "court " : "courts ") + c.join(", "); },
      recent: "Recent:", sendWa: "Send WhatsApp", waConfirm: "Send confirmation on WhatsApp:",
      courtTaken: function (name, free) { return name + " is taken at that time. " + (free.length ? "Free: " + (free.length === 1 ? "court " : "courts ") + free.join(", ") + "." : "No court is free then."); },
      waMsg: function (n, d, s, e, c, k, ref) { return "Hello " + n + "! Your booking at Nashira is confirmed: " + d + ", " + s + "–" + e + ", " + c + " (" + k + "). Booking number: " + ref + ". Free cancellation up to 24 hours before the start. See you on court!"; },
      tabClients: "Clients", clientsTitle: "Clients", clientsSearchPh: "Name, phone or booking number", modeWeek: "Week", weekHint: "Each line is a court, court 1 at the top. Tap a day to open it.",
      noBookingsWeek: "No bookings this week.", occupancy: function (p) { return p + "% of court time"; },
      prevDay: "Previous day", nextDay: "Next day", prevWeek: "Previous week", nextWeek: "Next week", free: "free",
      noPhone: "no phone", noClientsFound: "No clients found.", noClients: "No clients yet.", upcoming: "Upcoming",
      pastVisits: function (n) { return "Past (" + n + (n === 1 ? " visit)" : " visits)"); }, noneYet: "None.", bookForClient: "+ Booking for this client",
      requestsTitle: function (n) { return "Website requests waiting (" + n + ")"; }, requestedAgo: function (w) { return "sent " + w; },
      decline: "Decline", confirmDecline: function (r) { return "Decline request " + r + "? The time becomes free again. Let the client know on WhatsApp."; },
      pickTrainerToConfirm: "Choose the trainer for this lesson, then press Save to confirm it.", h_expired: "Released automatically: not confirmed in time",
      dragHint: "Drag to move · drag the bottom edge to change the length", dragHintTouch: "Hold, then drag to move",
      confirmMove: function (r, c, w) { return "Move " + r + " to " + c + ", " + w + "?"; }, confirmResize: function (r, w) { return "Change " + r + " to " + w + "?"; },
      lessonNeedsClient: "This lesson has no client yet. Choose or add the client, then press Save to move it.",
      moveBtn: "Move", movedMsg: "Booking moved", dropClash: "That time is taken, so the booking stays where it was.",
      tabCourses: "Courses", coursesTitle: "Courses", courseList: "Courses", payments: "Payments", addCourse: "+ New course",
      courseName: "Course name", monthlyFee: "Monthly fee (₺)", startsOn: "Starts", endsOn: "Ends (optional)", schedule: "Weekly schedule",
      addDay: "+ Add a day", maxStudents: "Max students (optional)", courseActive: "Course is running", addStudentPh: "Add a student: name or phone",
      addStudentBtn: "Add student", amount: "Amount (₺)", method: "Paid by", m_cash: "Cash", m_card: "Card", m_transfer: "Transfer", paidOn: "Paid on",
      markPaid: "Mark as paid", kind_class: "Course", course: "Course", cancelSession: "Cancel this session", openCourse: "Open course",
      inactive: "stopped", noSchedule: "No schedule yet", noCourses: "No courses yet.", newCourseTitle: "New course",
      studentsN: function (n) { return n + (n === 1 ? " student" : " students"); }, perMonth: function (m) { return m + " / month"; },
      paidOfN: function (mon, p, n) { return mon + ": " + p + " of " + n + " paid"; },
      paidLine: function (a, m, d) { return "Paid " + a + " · " + m + " · " + d; }, paidShort: "paid", notPaid: "not paid", undoPaid: "Undo",
      sendReminder: "Remind", noStudentsMonth: "No students in courses this month.",
      paySummary: function (p, n, got, due) { return p + " of " + n + " paid · " + got + " received · " + due + " still to come"; },
      payReminder: function (n, c, m, a) { return "Hello " + n + "! A friendly reminder from Nashira: the " + c + " fee for " + m + " (" + a + ") is due. You can pay at the club reception. Thank you!"; },
      confirmUndoPaid: function (a) { return "Take back this payment of " + a + "? It will show as not paid."; },
      alreadyPaid: "This month is already marked as paid.", paidSaved: "Payment saved",
      dayLbl: "Day", endLbl: "End", removeDay: "Remove this day",
      e_courseName: "Enter the course name (at least 2 letters).", e_dates: "The end date is before the start date.",
      e_slots: "Each day in the schedule must end after it starts, at most 4 hours.",
      clashesNote: function (list) { return "Saved. These sessions clash with other bookings and were not added: " + list + ". Move those bookings or change the schedule, then save again."; },
      courseSaved: function (n) { return n ? "Course saved · " + n + " sessions added to the calendar" : "Course saved"; },
      joined: function (d) { return "since " + d; }, removeStudent: "Remove", leftN: function (n) { return n + " earlier student" + (n === 1 ? "" : "s") + " left the course."; },
      noStudents: "No students yet.", confirmRemoveStudent: function (n, c) { return "Remove " + n + " from " + c + "? Their past payments stay recorded."; },
      courseFull: "The course is full.", alreadyInCourse: "This client is already in the course.", studentAdded: "Student added",
      undo: "Undo", keep: "Keep booking", priceLbl: "Price", e_client: "Choose a client for a lesson or trial lesson.",
      kind_court: "Court hire", kind_lesson: "Lesson", kind_trial: "Trial lesson", legendMine: "Created by me",
      mineTitle: "My upcoming bookings", mineHint: "Bookings you created or where you are the trainer, next 30 days.",
      staffTitle: "Staff", addStaff: "+ Add staff member",
      type: "Type", date: "Date", start: "Start", duration: "Duration", court: "Court", client: "Client", change: "Change",
      clientSearchPh: "Search name or phone", newClient: "+ New client",
      newClientNamed: function (q) { return "+ New client: " + q; }, checkNewClient: "This looks like a new client. Add their phone if you have it, then press Save again.", clientNamePh: "Full name",
      clientPhonePh: "Phone, e.g. +90 5xx xxx xx xx", back: "Back to search", trainer: "Trainer",
      whoHint: "Court hire for a trainer: leave the client empty and choose the trainer.",
      price: "Price (₺)", status: "Status", st_confirmed: "Confirmed", st_pending: "Waiting for confirmation", st_cancelled: "Cancelled",
      notes: "Notes", close: "Close", save: "Save", fullName: "Full name", phone: "Phone", role: "Role",
      role_trainer: "Trainer", role_admin: "Admin", tempPassword: "Temporary password (8+ characters)",
      tempPasswordHint: "Give this password to the person. They can change it after signing in.",
      newPassword: "New password (8+ characters)", repeatPassword: "Repeat new password",
      newBookingTitle: "New booking", editBookingTitle: "Change booking", noTrainer: "— no trainer —",
      courtN: function (n) { return "Court " + n; },
      dur: function (m) { var h = Math.floor(m / 60), r = m % 60; return (h ? h + " h" : "") + (h && r ? " " : "") + (r ? r + " min" : ""); },
      saved: "Booking saved", cancelledMsg: "Booking cancelled", restoredMsg: "Booking restored", confirmedMsg: "Booking confirmed",
      confirmCancel: function (r) { return "Cancel booking " + r + "? The time becomes free again."; },
      cancelBooking: "Cancel booking", edit: "Change", restore: "Restore", confirm: "Confirm",
      when: "When", ref: "Booking", createdBy: "Created", changedBy: "Last change", by: function (who, when) { return who + ", " + when; },
      whatsapp: "WhatsApp", call: "Call", history: "History", website: "website", someone: "someone",
      h_created: "created", h_changed: "changed", h_cancelled: "cancelled", h_restored: "restored", h_confirmed: "confirmed",
      noLongerEditable: "You can change only bookings you created, before they start.",
      e_overlap: "This court is already booked at that time.", e_hours: "Bookings must be between 07:00 and 24:00 on the same day.",
      e_half: "Bookings start and end on the hour or half hour.", e_trainer: "Choose a trainer for a lesson or trial.",
      e_person: "Choose a client, or a trainer for a trainer's own court hire.", e_past: "Only the admin can add or move a booking into the past.",
      e_started: "This booking has already started — only the admin can change it.", e_cancelled: "This booking is cancelled — only the admin can change it.",
      e_notAllowed: "You can't change this. Trainers can change only bookings they created.", e_generic: "Something went wrong. Please try again.",
      e_network: "No connection. Check the internet and try again.", e_login: "Wrong email or password.",
      e_inactive: "This account is switched off. Ask the club admin.", e_name: "Enter a full name (at least 2 letters).",
      e_phone: "Enter a valid phone number.", e_pw: "The password needs at least 8 characters.", e_pwMatch: "The two passwords are different.",
      e_email: "Enter a valid email.", e_emailTaken: "Someone already uses this email.", e_lastAdmin: "The club needs at least one active admin.",
      e_notYourself: "You can't switch yourself off.", e_price: "Enter a price of 0 or more.",
      loading: "Loading…", noBookings: "No bookings on this day.", count: function (n) { return n + (n === 1 ? " booking" : " bookings"); },
      noUpcoming: "Nothing booked in the next 30 days.",
      staffAdded: "Staff member added", staffSaved: "Saved", pwChanged: "Password changed", pwSetFor: function (n) { return "New password for " + n; },
      switchOff: "Switch off", switchOn: "Switch on", setPassword: "New password", editStaff: "Edit", addStaffTitle: "Add staff member",
      off: "switched off", you: "you", confirmOff: function (n) { return "Switch off " + n + "? They can no longer sign in. Their bookings stay."; },
      f_court_id: "court", f_starts_at: "time", f_ends_at: "time", f_kind: "type", f_client_id: "client", f_trainer_id: "trainer", f_price: "price", f_notes: "notes", f_status: "status"
    },
    tr: {
      locale: "tr-TR", staffArea: "Personel alanı", notConnected: "Rezervasyon veritabanına henüz bağlı değil.",
      email: "E-posta", password: "Şifre", signIn: "Giriş yap", forgotHint: "Şifrenizi mi unuttunuz? Kulüp yöneticisinden yeni şifre isteyin.",
      tabDay: "Gün", tabMine: "Rezervasyonlarım", tabStaff: "Personel", changePassword: "Şifremi değiştir", signOut: "Çıkış yap",
      today: "Bugün", showCancelled: "İptalleri göster", newBooking: "+ Yeni rezervasyon",
      modeList: "Liste", modeGrid: "Tablo", allFree: "Tüm kortlar boş", dayOver: "Bugün için başka boş saat yok.",
      freeCourts: function (c) { return "Boş: kort " + c.join(", "); },
      recent: "Son:", sendWa: "WhatsApp gönder", waConfirm: "WhatsApp'tan onay gönder:",
      courtTaken: function (name, free) { return name + " o saatte dolu. " + (free.length ? "Boş: kort " + free.join(", ") + "." : "O saatte boş kort yok."); },
      waMsg: function (n, d, s, e, c, k, ref) { return "Merhaba " + n + "! Nashira'daki rezervasyonunuz onaylandı: " + d + ", " + s + "–" + e + ", " + c + " (" + k + "). Rezervasyon numarası: " + ref + ". Başlangıçtan 24 saat öncesine kadar ücretsiz iptal edebilirsiniz. Kortta görüşmek üzere!"; },
      tabClients: "Müşteriler", clientsTitle: "Müşteriler", clientsSearchPh: "Ad, telefon ya da rezervasyon numarası", modeWeek: "Hafta", weekHint: "Her çizgi bir kort, en üstte kort 1. Açmak için bir güne dokunun.",
      noBookingsWeek: "Bu hafta rezervasyon yok.", occupancy: function (p) { return "kort zamanının %" + p + "'i"; },
      prevDay: "Önceki gün", nextDay: "Sonraki gün", prevWeek: "Önceki hafta", nextWeek: "Sonraki hafta", free: "boş",
      noPhone: "telefon yok", noClientsFound: "Müşteri bulunamadı.", noClients: "Henüz müşteri yok.", upcoming: "Yaklaşan",
      pastVisits: function (n) { return "Geçmiş (" + n + " ziyaret)"; }, noneYet: "Yok.", bookForClient: "+ Bu müşteriye rezervasyon",
      requestsTitle: function (n) { return "Bekleyen web talepleri (" + n + ")"; }, requestedAgo: function (w) { return "gönderildi: " + w; },
      decline: "Reddet", confirmDecline: function (r) { return r + " numaralı talep reddedilsin mi? Saat yeniden boşa çıkar. Müşteriye WhatsApp'tan haber verin."; },
      pickTrainerToConfirm: "Bu ders için antrenörü seçin, sonra onaylamak için Kaydet'e basın.", h_expired: "Otomatik olarak serbest bırakıldı: zamanında onaylanmadı",
      dragHint: "Taşımak için sürükleyin · süreyi değiştirmek için alt kenarı sürükleyin", dragHintTouch: "Basılı tutun, sonra sürükleyin",
      confirmMove: function (r, c, w) { return r + " şuraya taşınsın mı: " + c + ", " + w + "?"; }, confirmResize: function (r, w) { return r + " şöyle değiştirilsin mi: " + w + "?"; },
      lessonNeedsClient: "Bu dersin henüz müşterisi yok. Müşteriyi seçin ya da ekleyin, sonra taşımak için Kaydet'e basın.",
      moveBtn: "Taşı", movedMsg: "Rezervasyon taşındı", dropClash: "O saat dolu, rezervasyon yerinde kaldı.",
      tabCourses: "Kurslar", coursesTitle: "Kurslar", courseList: "Kurslar", payments: "Ödemeler", addCourse: "+ Yeni kurs",
      courseName: "Kurs adı", monthlyFee: "Aylık ücret (₺)", startsOn: "Başlangıç", endsOn: "Bitiş (isteğe bağlı)", schedule: "Haftalık program",
      addDay: "+ Gün ekle", maxStudents: "En fazla öğrenci (isteğe bağlı)", courseActive: "Kurs devam ediyor", addStudentPh: "Öğrenci ekle: ad ya da telefon",
      addStudentBtn: "Öğrenci ekle", amount: "Tutar (₺)", method: "Ödeme şekli", m_cash: "Nakit", m_card: "Kart", m_transfer: "Havale", paidOn: "Ödeme tarihi",
      markPaid: "Ödendi olarak işaretle", kind_class: "Kurs", course: "Kurs", cancelSession: "Bu dersi iptal et", openCourse: "Kursu aç",
      inactive: "durduruldu", noSchedule: "Henüz program yok", noCourses: "Henüz kurs yok.", newCourseTitle: "Yeni kurs",
      studentsN: function (n) { return n + " öğrenci"; }, perMonth: function (m) { return m + " / ay"; },
      paidOfN: function (mon, p, n) { return mon + ": " + n + " öğrenciden " + p + " ödedi"; },
      paidLine: function (a, m, d) { return a + " ödendi · " + m + " · " + d; }, paidShort: "ödendi", notPaid: "ödenmedi", undoPaid: "Geri al",
      sendReminder: "Hatırlat", noStudentsMonth: "Bu ay kurslarda öğrenci yok.",
      paySummary: function (p, n, got, due) { return n + " öğrenciden " + p + " ödedi · " + got + " alındı · " + due + " bekleniyor"; },
      payReminder: function (n, c, m, a) { return "Merhaba " + n + "! Nashira'dan küçük bir hatırlatma: " + c + " kursunun " + m + " ücreti (" + a + ") ödenmeyi bekliyor. Kulüp resepsiyonunda ödeyebilirsiniz. Teşekkürler!"; },
      confirmUndoPaid: function (a) { return a + " tutarındaki bu ödeme geri alınsın mı? Ödenmedi olarak görünecek."; },
      alreadyPaid: "Bu ay zaten ödendi olarak işaretli.", paidSaved: "Ödeme kaydedildi",
      dayLbl: "Gün", endLbl: "Bitiş", removeDay: "Bu günü kaldır",
      e_courseName: "Kurs adını girin (en az 2 harf).", e_dates: "Bitiş tarihi başlangıçtan önce.",
      e_slots: "Programdaki her gün başladıktan sonra bitmeli, en fazla 4 saat.",
      clashesNote: function (list) { return "Kaydedildi. Şu dersler başka rezervasyonlarla çakıştığı için eklenmedi: " + list + ". O rezervasyonları taşıyın ya da programı değiştirip tekrar kaydedin."; },
      courseSaved: function (n) { return n ? "Kurs kaydedildi · takvime " + n + " ders eklendi" : "Kurs kaydedildi"; },
      joined: function (d) { return d + " tarihinden beri"; }, removeStudent: "Çıkar", leftN: function (n) { return "Daha önce " + n + " öğrenci kurstan ayrıldı."; },
      noStudents: "Henüz öğrenci yok.", confirmRemoveStudent: function (n, c) { return n + ", " + c + " kursundan çıkarılsın mı? Geçmiş ödemeleri kayıtlı kalır."; },
      courseFull: "Kurs dolu.", alreadyInCourse: "Bu müşteri zaten kursta.", studentAdded: "Öğrenci eklendi",
      undo: "Geri al", keep: "Rezervasyonu koru", priceLbl: "Fiyat", e_client: "Ders ya da deneme dersi için müşteri seçin.",
      kind_court: "Kort kiralama", kind_lesson: "Ders", kind_trial: "Deneme dersi", legendMine: "Benim oluşturduklarım",
      mineTitle: "Yaklaşan rezervasyonlarım", mineHint: "Oluşturduğunuz ya da antrenörü olduğunuz rezervasyonlar, önümüzdeki 30 gün.",
      staffTitle: "Personel", addStaff: "+ Personel ekle",
      type: "Tür", date: "Tarih", start: "Başlangıç", duration: "Süre", court: "Kort", client: "Müşteri", change: "Değiştir",
      clientSearchPh: "Ad ya da telefon ara", newClient: "+ Yeni müşteri",
      newClientNamed: function (q) { return "+ Yeni müşteri: " + q; }, checkNewClient: "Bu yeni bir müşteri gibi görünüyor. Varsa telefonunu ekleyip tekrar Kaydet'e basın.", clientNamePh: "Ad soyad",
      clientPhonePh: "Telefon, örn. +90 5xx xxx xx xx", back: "Aramaya dön", trainer: "Antrenör",
      whoHint: "Antrenörün kendi kort kiralaması için müşteriyi boş bırakıp antrenörü seçin.",
      price: "Fiyat (₺)", status: "Durum", st_confirmed: "Onaylandı", st_pending: "Onay bekliyor", st_cancelled: "İptal edildi",
      notes: "Notlar", close: "Kapat", save: "Kaydet", fullName: "Ad soyad", phone: "Telefon", role: "Rol",
      role_trainer: "Antrenör", role_admin: "Yönetici", tempPassword: "Geçici şifre (en az 8 karakter)",
      tempPasswordHint: "Bu şifreyi kişiye iletin. Giriş yaptıktan sonra değiştirebilir.",
      newPassword: "Yeni şifre (en az 8 karakter)", repeatPassword: "Yeni şifreyi tekrarlayın",
      newBookingTitle: "Yeni rezervasyon", editBookingTitle: "Rezervasyonu değiştir", noTrainer: "— antrenör yok —",
      courtN: function (n) { return "Kort " + n; },
      dur: function (m) { var h = Math.floor(m / 60), r = m % 60; return (h ? h + " sa" : "") + (h && r ? " " : "") + (r ? r + " dk" : ""); },
      saved: "Rezervasyon kaydedildi", cancelledMsg: "Rezervasyon iptal edildi", restoredMsg: "Rezervasyon geri alındı", confirmedMsg: "Rezervasyon onaylandı",
      confirmCancel: function (r) { return r + " numaralı rezervasyon iptal edilsin mi? Saat yeniden boşa çıkar."; },
      cancelBooking: "Rezervasyonu iptal et", edit: "Değiştir", restore: "Geri al", confirm: "Onayla",
      when: "Zaman", ref: "Rezervasyon", createdBy: "Oluşturan", changedBy: "Son değişiklik", by: function (who, when) { return who + ", " + when; },
      whatsapp: "WhatsApp", call: "Ara", history: "Geçmiş", website: "web sitesi", someone: "biri",
      h_created: "oluşturdu", h_changed: "değiştirdi", h_cancelled: "iptal etti", h_restored: "geri aldı", h_confirmed: "onayladı",
      noLongerEditable: "Yalnızca kendi oluşturduğunuz rezervasyonları, başlamadan önce değiştirebilirsiniz.",
      e_overlap: "Bu kort o saatte zaten dolu.", e_hours: "Rezervasyonlar aynı gün 07:00 ile 24:00 arasında olmalı.",
      e_half: "Rezervasyonlar tam saatte ya da buçukta başlayıp biter.", e_trainer: "Ders ya da deneme dersi için antrenör seçin.",
      e_person: "Bir müşteri seçin ya da antrenörün kendi kort kiralaması için antrenörü seçin.", e_past: "Geçmişe rezervasyonu yalnızca yönetici ekleyebilir ya da taşıyabilir.",
      e_started: "Bu rezervasyon başladı — yalnızca yönetici değiştirebilir.", e_cancelled: "Bu rezervasyon iptal edildi — yalnızca yönetici değiştirebilir.",
      e_notAllowed: "Bunu değiştiremezsiniz. Antrenörler yalnızca kendi oluşturdukları rezervasyonları değiştirebilir.", e_generic: "Bir sorun oluştu. Lütfen tekrar deneyin.",
      e_network: "Bağlantı yok. İnterneti kontrol edip tekrar deneyin.", e_login: "E-posta ya da şifre yanlış.",
      e_inactive: "Bu hesap kapatıldı. Kulüp yöneticisine başvurun.", e_name: "Ad soyad girin (en az 2 harf).",
      e_phone: "Geçerli bir telefon numarası girin.", e_pw: "Şifre en az 8 karakter olmalı.", e_pwMatch: "İki şifre aynı değil.",
      e_email: "Geçerli bir e-posta girin.", e_emailTaken: "Bu e-posta zaten kullanılıyor.", e_lastAdmin: "Kulübün en az bir aktif yöneticisi olmalı.",
      e_notYourself: "Kendinizi kapatamazsınız.", e_price: "0 ya da daha yüksek bir fiyat girin.",
      loading: "Yükleniyor…", noBookings: "Bu gün rezervasyon yok.", count: function (n) { return n + " rezervasyon"; },
      noUpcoming: "Önümüzdeki 30 günde rezervasyon yok.",
      staffAdded: "Personel eklendi", staffSaved: "Kaydedildi", pwChanged: "Şifre değiştirildi", pwSetFor: function (n) { return n + " için yeni şifre"; },
      switchOff: "Kapat", switchOn: "Aç", setPassword: "Yeni şifre", editStaff: "Düzenle", addStaffTitle: "Personel ekle",
      off: "kapalı", you: "siz", confirmOff: function (n) { return n + " kapatılsın mı? Artık giriş yapamaz. Rezervasyonları kalır."; },
      f_court_id: "kort", f_starts_at: "saat", f_ends_at: "saat", f_kind: "tür", f_client_id: "müşteri", f_trainer_id: "antrenör", f_price: "fiyat", f_notes: "notlar", f_status: "durum"
    },
    ru: {
      locale: "ru-RU", staffArea: "Для сотрудников", notConnected: "База бронирований ещё не подключена.",
      email: "Эл. почта", password: "Пароль", signIn: "Войти", forgotHint: "Забыли пароль? Попросите администратора клуба задать новый.",
      tabDay: "День", tabMine: "Мои брони", tabStaff: "Сотрудники", changePassword: "Сменить пароль", signOut: "Выйти",
      today: "Сегодня", showCancelled: "Показать отменённые", newBooking: "+ Новая бронь",
      modeList: "Список", modeGrid: "Сетка", allFree: "Все корты свободны", dayOver: "На сегодня свободного времени больше нет.",
      freeCourts: function (c) { return "Свободно: " + (c.length === 1 ? "корт " : "корты ") + c.join(", "); },
      recent: "Недавние:", sendWa: "Отправить в WhatsApp", waConfirm: "Отправить подтверждение в WhatsApp:",
      courtTaken: function (name, free) { return name + " в это время занят. " + (free.length ? "Свободно: " + (free.length === 1 ? "корт " : "корты ") + free.join(", ") + "." : "Свободных кортов в это время нет."); },
      waMsg: function (n, d, s, e, c, k, ref) { return "Здравствуйте, " + n + "! Ваша бронь в Nashira подтверждена: " + d + ", " + s + "–" + e + ", " + c + " (" + k + "). Номер брони: " + ref + ". Бесплатная отмена — не позднее чем за 24 часа до начала. До встречи на корте!"; },
      tabClients: "Клиенты", clientsTitle: "Клиенты", clientsSearchPh: "Имя, телефон или номер брони", modeWeek: "Неделя", weekHint: "Каждая линия — корт, сверху корт 1. Нажмите на день, чтобы открыть его.",
      noBookingsWeek: "На этой неделе броней нет.", occupancy: function (p) { return p + "% времени кортов"; },
      prevDay: "Предыдущий день", nextDay: "Следующий день", prevWeek: "Предыдущая неделя", nextWeek: "Следующая неделя", free: "свободно",
      noPhone: "нет телефона", noClientsFound: "Клиенты не найдены.", noClients: "Клиентов пока нет.", upcoming: "Предстоящие",
      pastVisits: function (n) { var m10 = n % 10, m100 = n % 100; return "Прошедшие (" + n + (m10 === 1 && m100 !== 11 ? " визит)" : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? " визита)" : " визитов)"); }, noneYet: "Нет.", bookForClient: "+ Бронь для клиента",
      requestsTitle: function (n) { return "Заявки с сайта ждут ответа (" + n + ")"; }, requestedAgo: function (w) { return "отправлена " + w; },
      decline: "Отклонить", confirmDecline: function (r) { return "Отклонить заявку " + r + "? Время снова станет свободным. Сообщите клиенту в WhatsApp."; },
      pickTrainerToConfirm: "Выберите тренера для урока и нажмите «Сохранить», чтобы подтвердить.", h_expired: "Снята автоматически: не подтверждена вовремя",
      dragHint: "Перетащите, чтобы перенести · потяните нижний край, чтобы изменить длительность", dragHintTouch: "Удерживайте, затем перетащите",
      confirmMove: function (r, c, w) { return "Перенести " + r + " на " + c + ", " + w + "?"; }, confirmResize: function (r, w) { return "Изменить " + r + " на " + w + "?"; },
      lessonNeedsClient: "У этого урока ещё нет клиента. Выберите или добавьте клиента и нажмите «Сохранить», чтобы перенести.",
      moveBtn: "Перенести", movedMsg: "Бронь перенесена", dropClash: "Это время занято — бронь осталась на месте.",
      tabCourses: "Курсы", coursesTitle: "Курсы", courseList: "Курсы", payments: "Оплаты", addCourse: "+ Новый курс",
      courseName: "Название курса", monthlyFee: "Оплата в месяц (₺)", startsOn: "Начало", endsOn: "Окончание (необязательно)", schedule: "Расписание на неделю",
      addDay: "+ Добавить день", maxStudents: "Максимум учеников (необязательно)", courseActive: "Курс идёт", addStudentPh: "Добавить ученика: имя или телефон",
      addStudentBtn: "Добавить ученика", amount: "Сумма (₺)", method: "Способ оплаты", m_cash: "Наличные", m_card: "Карта", m_transfer: "Перевод", paidOn: "Дата оплаты",
      markPaid: "Отметить оплату", kind_class: "Курс", course: "Курс", cancelSession: "Отменить это занятие", openCourse: "Открыть курс",
      inactive: "остановлен", noSchedule: "Расписания пока нет", noCourses: "Курсов пока нет.", newCourseTitle: "Новый курс",
      studentsN: function (n) { var m10 = n % 10, m100 = n % 100; return n + (m10 === 1 && m100 !== 11 ? " ученик" : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? " ученика" : " учеников"); },
      perMonth: function (m) { return m + " / месяц"; },
      paidOfN: function (mon, p, n) { return mon + ": оплатили " + p + " из " + n; },
      paidLine: function (a, m, d) { return "Оплачено " + a + " · " + m + " · " + d; }, paidShort: "оплачено", notPaid: "не оплачено", undoPaid: "Отменить",
      sendReminder: "Напомнить", noStudentsMonth: "В этом месяце в курсах нет учеников.",
      paySummary: function (p, n, got, due) { return "оплатили " + p + " из " + n + " · получено " + got + " · ожидается " + due; },
      payReminder: function (n, c, m, a) { return "Здравствуйте, " + n + "! Небольшое напоминание от Nashira: оплата курса «" + c + "» за " + m + " (" + a + ") ещё не поступила. Оплатить можно на ресепшене клуба. Спасибо!"; },
      confirmUndoPaid: function (a) { return "Отменить эту оплату " + a + "? Она будет показана как неоплаченная."; },
      alreadyPaid: "Этот месяц уже отмечен как оплаченный.", paidSaved: "Оплата сохранена",
      dayLbl: "День", endLbl: "Конец", removeDay: "Убрать этот день",
      e_courseName: "Введите название курса (минимум 2 буквы).", e_dates: "Дата окончания раньше даты начала.",
      e_slots: "Каждое занятие в расписании должно заканчиваться после начала, максимум 4 часа.",
      clashesNote: function (list) { return "Сохранено. Эти занятия пересекаются с другими бронями и не добавлены: " + list + ". Перенесите те брони или измените расписание и сохраните ещё раз."; },
      courseSaved: function (n) { return n ? "Курс сохранён · в календарь добавлено занятий: " + n : "Курс сохранён"; },
      joined: function (d) { return "с " + d; }, removeStudent: "Убрать", leftN: function (n) { return "Ранее курс покинули: " + n + "."; },
      noStudents: "Учеников пока нет.", confirmRemoveStudent: function (n, c) { return "Убрать " + n + " из курса «" + c + "»? Прошлые оплаты сохранятся."; },
      courseFull: "Курс заполнен.", alreadyInCourse: "Этот клиент уже в курсе.", studentAdded: "Ученик добавлен",
      undo: "Вернуть", keep: "Оставить бронь", priceLbl: "Цена", e_client: "Для урока или пробного занятия выберите клиента.",
      kind_court: "Аренда корта", kind_lesson: "Урок", kind_trial: "Пробный урок", legendMine: "Созданы мной",
      mineTitle: "Мои ближайшие брони", mineHint: "Брони, которые вы создали или где вы тренер, на 30 дней вперёд.",
      staffTitle: "Сотрудники", addStaff: "+ Добавить сотрудника",
      type: "Тип", date: "Дата", start: "Начало", duration: "Длительность", court: "Корт", client: "Клиент", change: "Изменить",
      clientSearchPh: "Поиск по имени или телефону", newClient: "+ Новый клиент",
      newClientNamed: function (q) { return "+ Новый клиент: " + q; }, checkNewClient: "Похоже, это новый клиент. Добавьте телефон, если он есть, и снова нажмите «Сохранить».", clientNamePh: "Имя и фамилия",
      clientPhonePh: "Телефон, напр. +90 5xx xxx xx xx", back: "Назад к поиску", trainer: "Тренер",
      whoHint: "Корт для самого тренера: оставьте клиента пустым и выберите тренера.",
      price: "Цена (₺)", status: "Статус", st_confirmed: "Подтверждена", st_pending: "Ждёт подтверждения", st_cancelled: "Отменена",
      notes: "Заметки", close: "Закрыть", save: "Сохранить", fullName: "Имя и фамилия", phone: "Телефон", role: "Роль",
      role_trainer: "Тренер", role_admin: "Администратор", tempPassword: "Временный пароль (от 8 символов)",
      tempPasswordHint: "Передайте этот пароль сотруднику. После входа его можно сменить.",
      newPassword: "Новый пароль (от 8 символов)", repeatPassword: "Повторите новый пароль",
      newBookingTitle: "Новая бронь", editBookingTitle: "Изменить бронь", noTrainer: "— без тренера —",
      courtN: function (n) { return "Корт " + n; },
      dur: function (m) { var h = Math.floor(m / 60), r = m % 60; return (h ? h + " ч" : "") + (h && r ? " " : "") + (r ? r + " мин" : ""); },
      saved: "Бронь сохранена", cancelledMsg: "Бронь отменена", restoredMsg: "Бронь восстановлена", confirmedMsg: "Бронь подтверждена",
      confirmCancel: function (r) { return "Отменить бронь " + r + "? Время снова станет свободным."; },
      cancelBooking: "Отменить бронь", edit: "Изменить", restore: "Восстановить", confirm: "Подтвердить",
      when: "Когда", ref: "Бронь", createdBy: "Создал(а)", changedBy: "Последнее изменение", by: function (who, when) { return who + ", " + when; },
      whatsapp: "WhatsApp", call: "Позвонить", history: "История", website: "сайт", someone: "кто-то",
      h_created: "создал(а)", h_changed: "изменил(а)", h_cancelled: "отменил(а)", h_restored: "восстановил(а)", h_confirmed: "подтвердил(а)",
      noLongerEditable: "Менять можно только свои брони и только до их начала.",
      e_overlap: "Этот корт уже занят в это время.", e_hours: "Бронь должна быть с 07:00 до 24:00 в пределах одного дня.",
      e_half: "Бронь начинается и заканчивается ровно в час или в половину.", e_trainer: "Выберите тренера для урока или пробного занятия.",
      e_person: "Выберите клиента или тренера (если корт для самого тренера).", e_past: "Добавлять или переносить бронь в прошлое может только администратор.",
      e_started: "Бронь уже началась — изменить её может только администратор.", e_cancelled: "Бронь отменена — изменить её может только администратор.",
      e_notAllowed: "Это изменить нельзя. Тренеры меняют только созданные ими брони.", e_generic: "Что-то пошло не так. Попробуйте ещё раз.",
      e_network: "Нет связи. Проверьте интернет и попробуйте снова.", e_login: "Неверная почта или пароль.",
      e_inactive: "Эта учётная запись отключена. Обратитесь к администратору клуба.", e_name: "Введите имя и фамилию (минимум 2 буквы).",
      e_phone: "Введите корректный номер телефона.", e_pw: "Пароль должен быть не короче 8 символов.", e_pwMatch: "Пароли не совпадают.",
      e_email: "Введите корректную почту.", e_emailTaken: "Эта почта уже используется.", e_lastAdmin: "В клубе должен остаться хотя бы один активный администратор.",
      e_notYourself: "Нельзя отключить самого себя.", e_price: "Введите цену 0 или больше.",
      loading: "Загрузка…", noBookings: "На этот день броней нет.",
      count: function (n) { var m10 = n % 10, m100 = n % 100; return n + (m10 === 1 && m100 !== 11 ? " бронь" : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? " брони" : " броней"); },
      noUpcoming: "На ближайшие 30 дней ничего нет.",
      staffAdded: "Сотрудник добавлен", staffSaved: "Сохранено", pwChanged: "Пароль изменён", pwSetFor: function (n) { return "Новый пароль: " + n; },
      switchOff: "Отключить", switchOn: "Включить", setPassword: "Новый пароль", editStaff: "Изменить", addStaffTitle: "Новый сотрудник",
      off: "отключён", you: "вы", confirmOff: function (n) { return "Отключить " + n + "? Вход будет закрыт. Брони сохранятся."; },
      f_court_id: "корт", f_starts_at: "время", f_ends_at: "время", f_kind: "тип", f_client_id: "клиент", f_trainer_id: "тренер", f_price: "цена", f_notes: "заметки", f_status: "статус"
    }
  };
  var LANGS = ["en", "tr", "ru"], LANG_KEY = "nashira-staff-lang";
  var lang = (function () {
    var q = new URLSearchParams(location.search).get("lang");
    if (LANGS.indexOf(q) > -1) return q;
    try { var s = localStorage.getItem(LANG_KEY); if (LANGS.indexOf(s) > -1) return s; } catch (e) { /* blocked */ }
    var nav = (navigator.language || "tr").slice(0, 2).toLowerCase();
    return LANGS.indexOf(nav) > -1 ? nav : "tr";
  })();
  function t(k) {
    var v = T[lang][k] != null ? T[lang][k] : T.en[k];
    if (typeof v === "function") return v.apply(null, Array.prototype.slice.call(arguments, 1));
    return v != null ? v : k;
  }

  /* ---------- small helpers ---------- */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function hm(m) { return pad(Math.floor(m / 60)) + ":" + pad(m % 60); }
  function shifted(d) { return new Date(d.getTime() + CLUB.offsetMin * 60000); }
  function keyOf(d) { return shifted(d).toISOString().slice(0, 10); }               // club date "YYYY-MM-DD"
  function minOf(d) { var x = shifted(d); return x.getUTCHours() * 60 + x.getUTCMinutes(); }
  function addDays(k, n) { var d = new Date(k + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function iso(k, m) { if (m >= 1440) { k = addDays(k, 1); m -= 1440; } return k + "T" + hm(m) + ":00+03:00"; }
  function todayKey() { return keyOf(new Date()); }
  function span(b) {   // a booking's day and minutes in club time
    var s = new Date(b.starts_at), e = new Date(b.ends_at), k = keyOf(s), sm = minOf(s), em = minOf(e);
    if (keyOf(e) !== k) em += 1440;
    return { day: k, s: sm, e: em };
  }
  function fmtDay(k, opts) { return new Date(k + "T12:00:00Z").toLocaleDateString(t("locale"), Object.assign({ timeZone: "UTC" }, opts || { weekday: "long", day: "numeric", month: "long" })); }
  function fmtStamp(ts) { return new Date(ts).toLocaleString(t("locale"), { timeZone: CLUB.tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); }
  function waLink(phone) {
    var d = String(phone || "").replace(/\D/g, "");
    if (/^0\d{10}$/.test(d)) d = "90" + d.slice(1);
    else if (/^5\d{9}$/.test(d)) d = "90" + d;
    return d.length >= 10 ? "https://wa.me/" + d : null;
  }
  var toastTimer, toastFn = null;
  // toast(message) — or toast(message, buttonLabel, onClick) for a short-lived "Undo"
  function toast(msg, actionLabel, onAction) {
    var el = $("#toast"), btn = $("#toastAction");
    $("#toastText").textContent = msg;
    toastFn = onAction || null;
    btn.hidden = !onAction; btn.textContent = actionLabel || "";
    el.classList.toggle("has-action", !!onAction);
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); toastFn = null; }, onAction ? 7000 : 3000);
  }
  $("#toastAction").addEventListener("click", function () {
    var fn = toastFn; toastFn = null;
    $("#toast").classList.remove("show");
    if (fn) fn();
  });

  // a styled yes/no question instead of the browser's grey confirm box; resolves true / false
  function ask(text, yesLabel, noLabel, danger) {
    return new Promise(function (resolve) {
      var d = $("#askDlg"), yes = $("#askYes"), no = $("#askNo");
      $("#askText").textContent = text;
      yes.textContent = yesLabel; no.textContent = noLabel;
      yes.className = "btn " + (danger ? "danger-solid" : "primary");
      var done = function (v) { yes.onclick = no.onclick = null; d.onclose = null; if (d.open) d.close(); resolve(v); };
      yes.onclick = function () { done(true); };
      no.onclick = function () { done(false); };
      d.onclose = function () { done(false); };
      d.showModal();
      no.focus();
    });
  }
  function showErr(el, msg) {
    el.textContent = msg || ""; el.hidden = !msg;
    if (msg && el.closest("dialog")) el.scrollIntoView({ block: "nearest", behavior: "smooth" });   // long forms on phones
  }

  function errText(err) {
    if (!err) return t("e_generic");
    var m = [err.message, err.details, err.hint, err.code].join(" ");
    if (/Failed to fetch|NetworkError|network/i.test(m)) return t("e_network");
    if (/bookings_no_overlap/.test(m)) return t("e_overlap");
    if (/bookings_open_hours|bookings_time_order/.test(m)) return t("e_hours");
    if (/bookings_half_hours/.test(m)) return t("e_half");
    if (/bookings_lesson_needs_trainer/.test(m)) return t("e_trainer");
    if (/bookings_lesson_needs_client/.test(m)) return t("e_client");
    if (/bookings_has_person/.test(m)) return t("e_person");
    if (/past_booking/.test(m)) return t("e_past");
    if (/booking_started/.test(m)) return t("e_started");
    if (/booking_cancelled/.test(m)) return t("e_cancelled");
    if (/last_admin/.test(m)) return t("e_lastAdmin");
    if (/row-level security|permission denied|admin_confirms|admin_only/.test(m)) return t("e_notAllowed");
    if (/clients_phone_check|staff_phone_check/.test(m)) return t("e_phone");
    if (/full_name_check/.test(m)) return t("e_name");
    return t("e_generic");
  }

  /* ---------- state ---------- */
  var CFG = window.NASHIRA_STAFF_CONFIG || {};
  var sb = null, me = null, staff = [], staffById = {};
  var view = "day", day = todayKey(), dayBookings = [], showCancelled = false;
  var isAdmin = function () { return me && me.role === "admin"; };
  function staffName(id) { if (!id) return ""; var s = staffById[id]; return s ? s.full_name : t("someone"); }

  /* ---------- language ---------- */
  function applyLang() {
    document.documentElement.lang = lang;
    $$("[data-t]").forEach(function (el) { el.textContent = t(el.getAttribute("data-t")); });
    $$("[data-tp]").forEach(function (el) { el.setAttribute("placeholder", t(el.getAttribute("data-tp"))); });
    $$(".langs").forEach(function (box) {
      box.innerHTML = LANGS.map(function (l) {
        return '<button type="button" data-lang="' + l + '" aria-pressed="' + (l === lang) + '">' + l.toUpperCase() + "</button>";
      }).join("");
    });
    fillDurations();
    $("#fab").setAttribute("aria-label", t("newBooking").replace(/^\+\s*/, ""));
    if (me) render();
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-lang]");
    if (!b) return;
    lang = b.getAttribute("data-lang");
    try { localStorage.setItem(LANG_KEY, lang); } catch (err) { /* blocked */ }
    applyLang();
  });

  /* ---------- sign in / out ---------- */
  function showLogin(msg) {
    $("#appView").hidden = true; $("#loginView").hidden = false;
    showErr($("#loginError"), msg);
    me = null;
  }
  $("#loginForm").addEventListener("submit", function (e) {
    e.preventDefault();
    if (!sb) return;
    var btn = $("#loginForm button[type=submit]"); btn.disabled = true; showErr($("#loginError"), "");
    sb.auth.signInWithPassword({ email: $("#loginEmail").value.trim(), password: $("#loginPassword").value })
      .then(function (r) {
        btn.disabled = false;
        if (r.error) return showErr($("#loginError"), /fetch|network/i.test(r.error.message) ? t("e_network") : t("e_login"));
        $("#loginPassword").value = "";
        enter(r.data.user);
      });
  });
  $("#signOutBtn").addEventListener("click", function () { sb.auth.signOut().then(function () { showLogin(); }); });

  function enter(user) {
    sb.from("staff").select("*").eq("id", user.id).maybeSingle().then(function (r) {
      if (r.error || !r.data || !r.data.active) {
        sb.auth.signOut();
        return showLogin(r.error ? errText(r.error) : t("e_inactive"));
      }
      me = r.data;
      document.body.classList.toggle("is-admin", isAdmin());
      $("#meName").textContent = me.full_name;
      $("#loginView").hidden = true; $("#appView").hidden = false;
      loadStaff().then(function () { setView("day"); });
      listenForChanges();
    });
  }

  function loadStaff() {
    return sb.from("staff").select("*").order("full_name").then(function (r) {
      staff = r.data || [];
      staffById = {};
      staff.forEach(function (s) { staffById[s.id] = s; });
    });
  }

  /* ---------- me menu ---------- */
  $("#meBtn").addEventListener("click", function (e) {
    e.stopPropagation();
    var open = $("#meMenu").hidden;
    $("#meMenu").hidden = !open; $("#meBtn").setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("click", function (e) {
    if (!e.target.closest(".me")) { $("#meMenu").hidden = true; $("#meBtn").setAttribute("aria-expanded", "false"); }
  });

  /* ---------- views ---------- */
  $$(".tabs [data-view]").forEach(function (b) { b.addEventListener("click", function () { setView(b.getAttribute("data-view")); }); });
  function setView(v) {
    if (v === "staff" && !isAdmin()) v = "day";
    view = v;
    document.body.setAttribute("data-view", v);
    $$(".tabs [data-view]").forEach(function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-view") === v)); });
    $("#dayView").hidden = v !== "day"; $("#mineView").hidden = v !== "mine"; $("#staffView").hidden = v !== "staff";
    $("#clientsView").hidden = v !== "clients";
    $("#coursesView").hidden = v !== "courses";
    refresh();
  }
  function refresh() {
    if (!me) return;
    if (view === "day") loadDay();
    else if (view === "mine") loadMine();
    else if (view === "staff") loadStaff().then(renderStaff);
    else if (view === "clients") loadClients();
    else if (view === "courses") refreshCourses();
  }
  function render() {
    if (view === "day") renderDay();
    else if (view === "clients") loadClients();
    else if (view === "courses") renderCourses();
    else if (view === "mine") loadMine();
    else if (view === "staff") renderStaff();
  }

  /* ---------- day view ---------- */
  var MODE_KEY = "nashira-staff-mode";
  var mode = (function () {
    try { var s = localStorage.getItem(MODE_KEY); if (s === "list" || s === "grid") return s; } catch (e) { /* blocked */ }
    return phoneSize.matches ? "list" : "grid";
  })();
  function setMode(m) {
    var wasWeek = mode === "week";
    mode = m;
    try { localStorage.setItem(MODE_KEY, m); } catch (e) { /* blocked */ }
    if (wasWeek !== (m === "week")) loadDay(); else renderDay();   // the week needs 7 days of bookings
  }
  $$("#modeSeg [data-mode]").forEach(function (b) { b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")); }); });

  function goDay(k) { if (k && k !== day) { day = k; loadDay(); } }
  $("#prevDay").addEventListener("click", function () { goDay(addDays(day, mode === "week" ? -7 : -1)); });
  $("#nextDay").addEventListener("click", function () { goDay(addDays(day, mode === "week" ? 7 : 1)); });
  $("#todayBtn").addEventListener("click", function () { goDay(todayKey()); });
  $("#dayPick").addEventListener("change", function () { goDay(this.value); });
  // the day title is the date picker, so the date is shown once
  $("#dayTitleBtn").addEventListener("click", function () {
    var p = $("#dayPick");
    try { p.showPicker(); } catch (e) { p.focus(); p.click(); }
  });
  $("#showCancelled").addEventListener("change", function () { showCancelled = this.checked; renderDay(); });
  $("#weekStrip").addEventListener("click", function (e) {
    var b = e.target.closest("[data-day]");
    if (b) goDay(b.getAttribute("data-day"));
  });

  // a new booking at the next half hour (today) or 10:00, on the first court that is free then
  function newBookingNow(client) {
    var start = day === todayKey() ? Math.max(CLUB.open, Math.ceil((minOf(new Date()) + 1) / 30) * 30) : 10 * 60;
    start = Math.min(start, CLUB.close - 60);
    var busy = dayBookings.filter(function (b) { return b.status !== "cancelled"; }).map(function (b) { var sp = span(b); return { c: b.court_id, s: sp.s, e: sp.e }; });
    var court = 1;
    for (var c = 1; c <= CLUB.courts; c++) { if (!busy.some(function (x) { return x.c === c && x.s < start + 60 && x.e > start; })) { court = c; break; } }
    openBookingForm(null, { court: court, start: start, client: client || null });
  }
  $("#newBtn").addEventListener("click", function () { newBookingNow(); });
  $("#fab").addEventListener("click", function () { newBookingNow(); });

  // swipe left / right on the list to change day
  (function () {
    var x0 = null, y0 = null, el = $("#agenda");
    el.addEventListener("touchstart", function (e) { if (e.touches.length === 1) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
    el.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) goDay(addDays(day, dx < 0 ? 1 : -1));
    }, { passive: true });
  })();

  var loadSeq = 0, weekBookings = [];
  function mondayOf(k) { var dow = (new Date(k + "T12:00:00Z").getUTCDay() + 6) % 7; return addDays(k, -dow); }
  function loadDay() {
    var seq = ++loadSeq, week = mode === "week";
    var from = week ? mondayOf(day) : day, to = week ? addDays(from, 7) : addDays(day, 1);
    $("#dayPick").value = day;
    $("#dayStatus").textContent = t("loading");
    loadRequests();
    dayBookings = dayBookings.filter(function (b) { return span(b).day === day; });
    renderDay();
    sb.from("bookings").select("*, client:clients(id, full_name, phone), course:courses(id, name)")
      .gte("starts_at", iso(from, 0)).lt("starts_at", iso(to, 0)).order("starts_at")
      .then(function (r) {
        if (seq !== loadSeq) return;
        if (r.error) { $("#dayStatus").textContent = errText(r.error); return; }
        var rows = r.data || [];
        weekBookings = week ? rows : [];
        // dayBookings only ever holds the chosen day: the booking form checks clashes against it
        dayBookings = rows.filter(function (b) { return span(b).day === day; });
        renderDay();
      });
  }

  /* requests from the website waiting for the admin (they are released automatically after 12 hours) */
  var requestRows = [], reqSeq = 0;
  function loadRequests() {
    var box = $("#requestsBox");
    if (!isAdmin()) { box.hidden = true; return; }
    var seq = ++reqSeq;
    sb.from("bookings").select("*, client:clients(id, full_name, phone), course:courses(id, name)").eq("status", "pending")
      .gte("starts_at", new Date().toISOString()).order("starts_at").limit(30).then(function (r) {
        if (seq !== reqSeq || r.error) return;
        requestRows = r.data || [];
        box.hidden = !requestRows.length;
        if (!requestRows.length) return;
        box.innerHTML = "<h2>" + esc(t("requestsTitle", requestRows.length)) + "</h2>" + requestRows.map(function (b) {
          var sp = span(b);
          return '<button type="button" class="req" data-id="' + b.id + '"><span class="when">' +
            esc(fmtDay(sp.day, { weekday: "short", day: "numeric", month: "short" })) + "<b>" + hm(sp.s) + "–" + hm(sp.e) + "</b></span>" +
            '<span class="main"><b>' + esc(whoOf(b)) + "</b><small>" + '<span class="pill ' + b.kind + '">' + esc(t("kind_" + b.kind)) + "</span> " +
            esc(t("courtN", b.court_id)) + " · " + esc(t("requestedAgo", fmtStamp(b.created_at))) + "</small></span>" +
            '<span class="go" aria-hidden="true">›</span></button>';
        }).join("");
      });
  }
  $("#requestsBox").addEventListener("click", function (e) {
    var it = e.target.closest("[data-id]");
    if (it) openDetail(requestRows.find(function (b) { return String(b.id) === it.getAttribute("data-id"); }));
  });

  // share of court time as text: "<1" rather than a misleading "0" when a little is booked
  function pctText(f) { var p = Math.round(f * 100); return f > 0 && p < 1 ? "<1" : String(p); }

  /* "3 bookings · 9% of court time · ₺4,000" (the money only for the admin) */
  function summary(list, days) {
    var active = list.filter(function (b) { return b.status !== "cancelled"; });
    if (!active.length) return days > 1 ? t("noBookingsWeek") : t("noBookings");
    var mins = 0, money = 0;
    active.forEach(function (b) { var sp = span(b); mins += sp.e - sp.s; money += Number(b.price) || 0; });
    var parts = [t("count", active.length), t("occupancy", pctText(mins / (days * CLUB.courts * (CLUB.close - CLUB.open))))];
    if (isAdmin()) parts.push("₺" + money.toLocaleString(t("locale")));
    return parts.join(" · ");
  }

  function renderWeek() {
    var d = new Date(day + "T12:00:00Z"), dow = (d.getUTCDay() + 6) % 7, monday = addDays(day, -dow), today = todayKey(), html = "";
    for (var i = 0; i < 7; i++) {
      var k = addDays(monday, i), dd = new Date(k + "T12:00:00Z");
      html += '<button type="button" data-day="' + k + '" aria-pressed="' + (k === day) + '"' + (k === today ? ' class="is-today"' : "") +
        ' aria-label="' + esc(fmtDay(k)) + '"><small>' + esc(dd.toLocaleDateString(t("locale"), { weekday: "short", timeZone: "UTC" })) +
        "</small><b>" + dd.getUTCDate() + "</b></button>";
    }
    $("#weekStrip").innerHTML = html;
  }

  function renderDay() {
    var k = day, isToday = k === todayKey();
    ROW = phoneSize.matches ? 36 : 26;
    var week = mode === "week", mon = mondayOf(k);
    $("#dayTitle").textContent = week
      ? fmtDay(mon, { day: "numeric", month: "short" }) + " – " + fmtDay(addDays(mon, 6), { day: "numeric", month: "short" })
      : fmtDay(k);
    $("#dayPick").value = k;
    $("#todayBtn").hidden = week ? mon === mondayOf(todayKey()) : isToday;
    $("#prevDay").setAttribute("aria-label", week ? t("prevWeek") : t("prevDay"));
    $("#nextDay").setAttribute("aria-label", week ? t("nextWeek") : t("nextDay"));
    ["list", "grid", "week"].forEach(function (m) { $("#dayView").classList.toggle("mode-" + m, mode === m); });
    $$("#modeSeg [data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === mode)); });
    renderWeek();
    $("#dayStatus").textContent = week ? summary(weekBookings, 7) : summary(dayBookings, 1);
    if (mode === "list") renderAgenda(); else if (mode === "grid") renderGrid(); else renderWeekView();
  }

  /* week view: one row per day, one thin timeline per court; tap a day to open it */
  function renderWeekView() {
    var mon = mondayOf(day), today = todayKey(), span0 = CLUB.close - CLUB.open, html = '<div class="wk-head"><span></span><span class="wk-scale">';
    for (var h = 8; h < 24; h += 2) html += '<i style="left:' + ((h * 60 - CLUB.open) / span0 * 100) + '%">' + pad(h) + "</i>";
    html += "</span></div>";
    for (var i = 0; i < 7; i++) {
      var k = addDays(mon, i), list = weekBookings.filter(function (b) { return span(b).day === k && b.status !== "cancelled"; });
      var mins = list.reduce(function (s, b) { var sp = span(b); return s + sp.e - sp.s; }, 0);
      var pct = pctText(mins / (CLUB.courts * span0));
      html += '<button type="button" class="wk-day' + (k === today ? " is-today" : "") + (k < today ? " is-past" : "") + '" data-day="' + k + '">' +
        '<span class="wk-label"><b>' + esc(fmtDay(k, { weekday: "short", day: "numeric" })) + "</b><small>" +
        (list.length ? esc(t("count", list.length)) + " · " + pct + "%" : esc(t("free"))) + "</small></span><span class=\"wk-courts\">";
      for (var c = 1; c <= CLUB.courts; c++) {
        html += '<span class="wk-bar" title="' + esc(t("courtN", c)) + '">';
        list.filter(function (b) { return b.court_id === c; }).forEach(function (b) {
          var sp = span(b);
          html += '<i class="' + b.kind + '" style="left:' + ((sp.s - CLUB.open) / span0 * 100) + "%;width:" + ((sp.e - sp.s) / span0 * 100) + '%"></i>';
        });
        html += "</span>";
      }
      html += "</span></button>";
    }
    $("#weekView").innerHTML = html + '<p class="hint wk-hint">' + esc(t("weekHint")) + "</p>";
  }
  $("#weekView").addEventListener("click", function (e) {
    var b = e.target.closest("[data-day]");
    if (!b) return;
    day = b.getAttribute("data-day");
    setMode(phoneSize.matches ? "list" : "grid");   // open that day
  });

  function whoOf(b) { return b.course ? b.course.name : b.client ? b.client.full_name : staffName(b.trainer_id); }

  /* list view: bookings in time order, with the free times between them (tap a free time to book it) */
  function renderAgenda() {
    var k = day, today = todayKey(), nowM = minOf(new Date());
    var from = k < today ? CLUB.close : k === today ? Math.max(CLUB.open, Math.floor(nowM / 30) * 30) : CLUB.open;
    var active = dayBookings.filter(function (b) { return b.status !== "cancelled"; });
    var spans = active.map(function (b) { return { c: b.court_id, sp: span(b) }; });
    var items = [];

    // free times: group consecutive half hours that have the same free courts
    var run = null;
    for (var m = from; m < CLUB.close; m += 30) {
      var free = [];
      for (var c = 1; c <= CLUB.courts; c++) {
        if (!spans.some(function (x) { return x.c === c && x.sp.s <= m && x.sp.e > m; })) free.push(c);
      }
      var key = free.join(",");
      if (run && run.key === key && run.e === m) run.e = m + 30;
      else { run = free.length ? { type: "free", s: m, e: m + 30, key: key, courts: free } : null; if (run) items.push(run); }
      if (!free.length) run = null;
    }

    dayBookings.filter(function (b) { return showCancelled || b.status !== "cancelled"; }).forEach(function (b) {
      items.push({ type: "bk", s: span(b).s, b: b });
    });
    items.sort(function (a, b) { return a.s - b.s || (a.type === "bk" ? -1 : 1); });

    var html = items.map(function (it) {
      if (it.type === "free") {
        var label = it.courts.length === CLUB.courts ? t("allFree") : t("freeCourts", it.courts);
        return '<button type="button" class="free-row" data-start="' + it.s + '" data-court="' + it.courts[0] + '">' +
          '<span class="time">' + hm(it.s) + "–" + hm(it.e) + "</span><span class=\"what\">" + esc(label) + "</span>" +
          '<span class="plus" aria-hidden="true">+</span></button>';
      }
      var b = it.b, sp = span(b);
      var trainerLine = b.trainer_id && b.client ? esc(staffName(b.trainer_id)) : "";
      return '<button type="button" class="card ' + b.kind + (b.created_by === me.id ? " mine" : "") + (b.status !== "confirmed" ? " " + b.status : "") + '" data-id="' + b.id + '">' +
        '<span class="time">' + hm(sp.s) + "–" + hm(sp.e) + "<small>" + esc(t("courtN", b.court_id)) + "</small></span>" +
        '<span class="main"><b>' + esc(whoOf(b)) + "</b>" +
        '<small><span class="pill ' + b.kind + '">' + esc(t("kind_" + b.kind)) + "</span>" +
        (b.status === "pending" ? ' <span class="pill pending">' + esc(t("st_pending")) + "</span>" : "") +
        (b.status === "cancelled" ? ' <span class="pill cancelled">' + esc(t("st_cancelled")) + "</span>" : "") +
        (trainerLine ? " " + trainerLine : "") + "</small></span></button>";
    }).join("");

    if (k >= today && from >= CLUB.close && !items.some(function (i) { return i.type === "free"; })) {
      html += '<p class="empty">' + esc(t("dayOver")) + "</p>";
    }
    if (!html) html = '<p class="empty">' + esc(t("noBookings")) + "</p>";
    $("#agenda").innerHTML = html;
  }

  $("#agenda").addEventListener("click", function (e) {
    var card = e.target.closest(".card");
    if (card) return openDetail(dayBookings.find(function (b) { return String(b.id) === card.getAttribute("data-id"); }));
    var fr = e.target.closest(".free-row");
    if (fr) openBookingForm(null, { court: +fr.getAttribute("data-court"), start: +fr.getAttribute("data-start") });
  });

  /* grid view: courts side by side */
  function renderGrid() {
    var k = day, isToday = k === todayKey(), nowM = minOf(new Date()), past = k < todayKey();
    var g = $("#grid");
    g.style.setProperty("--row", ROW + "px");
    g.style.setProperty("--courts", CLUB.courts);
    var html = '<div class="gh corner"></div>';
    for (var c = 1; c <= CLUB.courts; c++) html += '<div class="gh">' + esc(t("courtN", c)) + "</div>";
    html += '<div class="times">';
    for (var m = CLUB.open; m < CLUB.close; m += 30) html += "<div>" + hm(m) + "</div>";
    html += "</div>";
    var visible = dayBookings.filter(function (b) { return showCancelled || b.status !== "cancelled"; });
    for (c = 1; c <= CLUB.courts; c++) {
      html += '<div class="col" data-court="' + c + '">';
      for (m = CLUB.open; m < CLUB.close; m += 30) {
        var isPast = past || (isToday && m + 30 <= nowM);
        html += '<button class="slot' + (isPast ? " past" : "") + '" data-m="' + m + '"' +
          (isPast && !isAdmin() ? " disabled" : "") + ' aria-label="' + esc(t("courtN", c) + ", " + hm(m)) + '"></button>';
      }
      visible.filter(function (b) { return b.court_id === c; }).forEach(function (b) {
        var sp = span(b), top = (sp.s - CLUB.open) / 30 * ROW, h = (sp.e - sp.s) / 30 * ROW - 2;
        var line2 = t("kind_" + b.kind) + (b.trainer_id && b.client ? " · " + staffName(b.trainer_id) : "");
        var movable = b.status !== "cancelled" && b.kind !== "class" && canEdit(b);   // course sessions follow the course schedule
        html += '<button class="bk ' + b.kind + (b.created_by === me.id ? " mine" : "") + (b.status !== "confirmed" ? " " + b.status : "") +
          (movable ? " can-drag" : "") + '" data-id="' + b.id + '" style="top:' + (top + 1) + "px;height:" + h + 'px"' +
          (movable ? ' title="' + esc(t(phoneSize.matches ? "dragHintTouch" : "dragHint")) + '"' : "") + ">" +
          '<span class="t">' + hm(sp.s) + "–" + hm(sp.e) + "</span><b>" + esc(whoOf(b)) + "</b>" +
          (h > 2 * ROW - 6 ? "<span>" + esc(line2) + "</span>" : "") +
          (movable ? '<i class="grip" aria-hidden="true"></i>' : "") + "</button>";
      });
      html += "</div>";
    }
    if (isToday && nowM >= CLUB.open && nowM < CLUB.close) html += '<div class="now-line" id="nowLine"></div>';
    g.innerHTML = html;
    var nl = $("#nowLine");
    if (nl) nl.style.top = ($(".gh", g).offsetHeight + (nowM - CLUB.open) / 30 * ROW) + "px";
    fitGrid();
  }

  // the grid fills the screen down to the bottom (or the phone tab bar), so there is one scroll area, not two
  function fitGrid() {
    var w = $("#gridWrap");
    if (w.offsetParent === null) return;
    var bar = phoneSize.matches ? $(".tabs").offsetHeight : 0;
    w.style.height = Math.max(260, window.innerHeight - w.getBoundingClientRect().top - bar - 12) + "px";
  }
  window.addEventListener("resize", function () { if (me && view === "day") renderDay(); });

  /* ---------- drag a booking to another court / time, or drag its bottom edge to change the length ----------
     mouse: press and move; touch: hold about half a second, then move (a quick swipe still scrolls).
     Nothing is saved until the drop is confirmed; the database still refuses clashes. */
  var drag = null, suppressClick = false;

  function stdPrice(kind, start, dur) {
    if (kind === "trial") return 0;
    var sum = 0;
    for (var m = start; m < start + dur; m += 30) sum += (m >= CLUB.peakFrom ? CLUB.pricePeak : CLUB.priceDay) / 2;
    if (kind === "lesson") sum += CLUB.coachPerHour * dur / 60;
    return Math.round(sum);
  }

  $("#grid").addEventListener("pointerdown", function (e) {
    var el = e.target.closest(".bk.can-drag");
    if (!el || drag || e.button > 0) return;
    var b = dayBookings.find(function (x) { return String(x.id) === el.getAttribute("data-id"); });
    if (!b) return;
    var sp = span(b);
    drag = {
      el: el, b: b, id: e.pointerId, touch: e.pointerType !== "mouse",
      mode: e.target.classList.contains("grip") ? "resize" : "move",
      x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY,
      s0: sp.s, e0: sp.e, court0: b.court_id, s: sp.s, e: sp.e, court: b.court_id,
      grabY: e.clientY - el.getBoundingClientRect().top, active: false, timer: null
    };
    if (drag.touch) {
      drag.timer = setTimeout(function () { if (drag && !drag.active) startDrag(); }, 450);
    }
  });

  function startDrag() {
    var d = drag;
    d.active = true;
    try { d.el.setPointerCapture(d.id); } catch (err) { /* pointer already gone */ }
    if (navigator.vibrate) { try { navigator.vibrate(15); } catch (err) { /* not allowed */ } }
    d.el.classList.add("drag-src");
    $("#grid").classList.add("dragging");
    d.ghost = document.createElement("div");
    d.ghost.className = "ghost " + d.b.kind;
    $("#grid").appendChild(d.ghost);
    d.busy = dayBookings.filter(function (x) { return x.status !== "cancelled" && x.id !== d.b.id; })
      .map(function (x) { var s = span(x); return { c: x.court_id, s: s.s, e: s.e }; });
    placeGhost();
    autoScroll();
  }

  function colAt(clientX) {
    var cols = $$("#grid .col"), best = null, bestDist = Infinity;
    cols.forEach(function (c) {
      var r = c.getBoundingClientRect(), mid = (r.left + r.right) / 2, dist = Math.abs(clientX - mid);
      if (clientX >= r.left && clientX < r.right) dist = -1;
      if (dist < bestDist) { bestDist = dist; best = c; }
    });
    return best;
  }

  function placeGhost() {
    var d = drag, dur = d.e0 - d.s0;
    var col = d.mode === "move" ? colAt(d.x) : $('#grid .col[data-court="' + d.court0 + '"]');
    var top = col.getBoundingClientRect().top;
    if (d.mode === "move") {
      d.court = +col.getAttribute("data-court");
      var s = CLUB.open + Math.round((d.y - d.grabY - top) / ROW) * 30;
      d.s = Math.max(CLUB.open, Math.min(CLUB.close - dur, s));
      d.e = d.s + dur;
    } else {
      var e = CLUB.open + Math.round((d.y - top) / ROW) * 30;
      d.e = Math.max(d.s0 + 30, Math.min(CLUB.close, e));
    }
    var nowM = day === todayKey() ? minOf(new Date()) : day < todayKey() ? 1440 : -1;
    d.ok = isFree(d.busy, d.court, d.s, d.e) && (isAdmin() || d.s >= nowM);
    d.changed = d.s !== d.s0 || d.e !== d.e0 || d.court !== d.court0;
    var g = d.ghost;
    g.classList.toggle("bad", !d.ok);
    g.style.left = (col.offsetLeft + 3) + "px";
    g.style.width = (col.offsetWidth - 6) + "px";
    g.style.top = (col.offsetTop + (d.s - CLUB.open) / 30 * ROW + 1) + "px";
    g.style.height = ((d.e - d.s) / 30 * ROW - 2) + "px";
    g.innerHTML = "<b>" + hm(d.s) + "–" + hm(d.e) + "</b><span>" + esc(t("courtN", d.court)) + "</span>";
  }

  // near the edge of the grid, keep scrolling so far courts and late hours can be reached
  function autoScroll() {
    if (!drag || !drag.active) return;
    var w = $("#gridWrap"), r = w.getBoundingClientRect(), edge = 44, dx = 0, dy = 0;
    if (drag.x < r.left + edge + 54) dx = -12; else if (drag.x > r.right - edge) dx = 12;
    if (drag.y < r.top + edge + 34) dy = -12; else if (drag.y > r.bottom - edge) dy = 12;
    if (dx || dy) { w.scrollLeft += dx; w.scrollTop += dy; placeGhost(); }
    drag.raf = requestAnimationFrame(autoScroll);
  }

  $("#grid").addEventListener("pointermove", function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag.x = e.clientX; drag.y = e.clientY;
    var moved = Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0);
    if (!drag.active) {
      if (drag.touch) { if (moved > 10) endDrag(); }   // moving before the hold = scrolling
      else if (moved > 5) startDrag();
      return;
    }
    e.preventDefault();
    placeGhost();
  });
  // while a booking is lifted, a finger moving must not scroll the page
  $("#grid").addEventListener("touchmove", function (e) { if (drag && drag.active) e.preventDefault(); }, { passive: false });
  $("#grid").addEventListener("contextmenu", function (e) { if (e.target.closest(".bk.can-drag")) e.preventDefault(); });
  $("#grid").addEventListener("pointercancel", function (e) { if (drag && e.pointerId === drag.id) endDrag(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && drag && drag.active) endDrag(); });

  $("#grid").addEventListener("pointerup", function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag;
    if (!d.active) { endDrag(); return; }           // a plain tap or click: open the booking as usual
    suppressClick = true;
    setTimeout(function () { suppressClick = false; }, 400);
    placeGhost();
    var result = { ok: d.ok, changed: d.changed, b: d.b, court: d.court, s: d.s, e: d.e, mode: d.mode };
    endDrag(true);
    if (!result.changed) return renderGrid();
    if (result.ok && result.b.kind !== "court" && !result.b.client_id) return moveNeedsClient(result);
    if (!result.ok) { renderGrid(); return toast(t(isFree(dayBookings.filter(function (x) { return x.status !== "cancelled" && x.id !== result.b.id; })
      .map(function (x) { var s = span(x); return { c: x.court_id, s: s.s, e: s.e }; }), result.court, result.s, result.e) ? "e_past" : "dropClash")); }
    confirmMove(result);
  });

  function endDrag(keepGhost) {
    var d = drag;
    if (!d) return;
    clearTimeout(d.timer);
    if (d.raf) cancelAnimationFrame(d.raf);
    if (d.ghost && !keepGhost) d.ghost.remove();
    d.el.classList.remove("drag-src");
    $("#grid").classList.remove("dragging");
    drag = null;
    if (d.active && !keepGhost) renderGrid();
  }

  // an older lesson / trial without a client can only be saved with one: open the form at the new time and ask for the client
  function moveNeedsClient(r) {
    renderGrid();
    openBookingForm(r.b);
    var dur = r.e - r.s;
    if (!$('#fDur option[value="' + dur + '"]')) $("#fDur").insertAdjacentHTML("beforeend", '<option value="' + dur + '">' + esc(t("dur", dur)) + "</option>");
    $("#fCourt").value = String(r.court);
    $("#fStart").value = String(r.s);
    $("#fDur").value = String(dur);
    $("#fStart").dispatchEvent(new Event("change"));   // the suggested price follows
    renderChips();
    scrollToChosenTime();
    showErr($("#bookingError"), t("lessonNeedsClient"));
    $("#clientSearch").focus();
  }

  function confirmMove(r) {
    var b = r.b, sp = span(b), when = hm(r.s) + "–" + hm(r.e);
    var q = r.mode === "resize" ? t("confirmResize", b.ref, when) : t("confirmMove", b.ref, t("courtN", r.court), when);
    ask(q, r.mode === "resize" ? t("change") : t("moveBtn"), t("keep"), false).then(function (yes) {
      if (!yes) return renderGrid();
      var before = { court_id: b.court_id, starts_at: b.starts_at, ends_at: b.ends_at, price: b.price };
      var row = { court_id: r.court, starts_at: iso(day, r.s), ends_at: iso(day, r.e) };
      // a standard price follows the new time / length; a price set by hand stays
      if (b.price != null && Number(b.price) === stdPrice(b.kind, sp.s, sp.e - sp.s)) row.price = stdPrice(b.kind, r.s, r.e - r.s);
      sb.from("bookings").update(row).eq("id", b.id).select("id").then(function (res) {
        if (res.error || !res.data || !res.data.length) { renderGrid(); return toast(res.error ? errText(res.error) : t("e_notAllowed")); }
        toast(t("movedMsg"), t("undo"), function () {
          sb.from("bookings").update(before).eq("id", b.id).select("id").then(function (u) {
            toast(u.error ? errText(u.error) : t("restoredMsg")); refresh();
          });
        });
        refresh();
      });
    });
  }

  $("#grid").addEventListener("click", function (e) {
    if (suppressClick) { suppressClick = false; return; }   // the click that ends a drag
    var bk = e.target.closest(".bk");
    if (bk) return openDetail(dayBookings.find(function (b) { return String(b.id) === bk.getAttribute("data-id"); }));
    var slot = e.target.closest(".slot");
    if (slot && !slot.disabled) openBookingForm(null, { court: +slot.parentNode.getAttribute("data-court"), start: +slot.getAttribute("data-m") });
  });

  /* scroll the grid to around now (or 08:00) once per day change */
  var scrolledFor = null;
  new MutationObserver(function () {
    if (scrolledFor === day || view !== "day") return;
    scrolledFor = day;
    var target = day === todayKey() ? Math.max(CLUB.open, minOf(new Date()) - 60) : 8 * 60;
    $("#gridWrap").scrollTop = (target - CLUB.open) / 30 * ROW;
  }).observe($("#grid"), { childList: true });

  /* ---------- my bookings ---------- */
  function loadMine() {
    var list = $("#mineList");
    list.innerHTML = '<p class="empty">' + esc(t("loading")) + "</p>";
    sb.from("bookings").select("*, client:clients(id, full_name, phone), course:courses(id, name)")
      .or("created_by.eq." + me.id + ",trainer_id.eq." + me.id)
      .neq("status", "cancelled")
      .gte("ends_at", new Date().toISOString()).lt("starts_at", iso(addDays(todayKey(), 30), 0))
      .order("starts_at")
      .then(function (r) {
        if (r.error) { list.innerHTML = '<p class="notice error">' + esc(errText(r.error)) + "</p>"; return; }
        var rows = r.data || [];
        if (!rows.length) { list.innerHTML = '<p class="empty">' + esc(t("noUpcoming")) + "</p>"; return; }
        var html = "", last = null;
        rows.forEach(function (b) {
          var sp = span(b);
          if (sp.day !== last) { html += "<h3>" + esc(fmtDay(sp.day)) + "</h3>"; last = sp.day; }
          var who = whoOf(b);
          html += '<button class="item clickable" data-id="' + b.id + '"><div class="main"><b>' + hm(sp.s) + "–" + hm(sp.e) + " · " + esc(t("courtN", b.court_id)) +
            " · " + esc(who) + '</b><small><span class="pill ' + b.kind + '">' + esc(t("kind_" + b.kind)) + "</span>" +
            (b.trainer_id && b.client ? " " + esc(staffName(b.trainer_id)) : "") + (b.status === "pending" ? ' <span class="pill pending">' + esc(t("st_pending")) + "</span>" : "") +
            "</small></div></button>";
        });
        list.innerHTML = html;
        mineRows = rows;
      });
  }
  var mineRows = [];
  $("#mineList").addEventListener("click", function (e) {
    var it = e.target.closest("[data-id]");
    if (it) openDetail(mineRows.find(function (b) { return String(b.id) === it.getAttribute("data-id"); }));
  });

  /* ---------- booking details ---------- */
  function canEdit(b) {
    if (isAdmin()) return true;
    return b.created_by === me.id && b.status !== "cancelled" && new Date(b.starts_at) > new Date();
  }
  var detailB = null;
  function openDetail(b) {
    if (!b) return;
    detailB = b;
    var sp = span(b);
    $("#detailTitle").textContent = t("ref") + " " + b.ref;
    var phone = b.client && b.client.phone, wa = waLink(phone);
    var rows = [
      [t("when"), fmtDay(sp.day) + ", " + hm(sp.s) + "–" + hm(sp.e)],
      [t("court"), t("courtN", b.court_id)],
      [t("type"), t("kind_" + b.kind)],
      b.course ? [t("course"), esc(b.course.name), true] :
      [t("client"), b.client ? esc(b.client.full_name) + (phone ? '<span class="contact"><a href="tel:' + esc(phone.replace(/[^\d+]/g, "")) + '">' + esc(phone) + "</a>" +
        (wa ? '<a href="' + wa + '" target="_blank" rel="noopener">' + esc(t("whatsapp")) + "</a>" : "") + "</span>" : "") : "—", true],
      [t("trainer"), b.trainer_id ? staffName(b.trainer_id) : "—"],
      [t("priceLbl"), b.price != null ? "₺" + Number(b.price).toLocaleString(t("locale")) : "—"],
      [t("status"), t("st_" + b.status)],
      [t("notes"), b.notes || "—"],
      [t("createdBy"), t("by", b.source === "website" ? t("website") : staffName(b.created_by), fmtStamp(b.created_at))]
    ];
    if (b.updated_by && b.updated_at !== b.created_at) rows.push([t("changedBy"), t("by", staffName(b.updated_by), fmtStamp(b.updated_at))]);
    $("#detailBody").innerHTML = '<dl class="facts">' + rows.map(function (r) {
      return "<dt>" + esc(r[0]) + "</dt><dd>" + (r[2] ? r[1] : esc(r[1])) + "</dd>";
    }).join("") + "</dl>" +
      (b.status !== "cancelled" && waLink(phone) ? '<div class="wa-confirm"><span>' + esc(t("waConfirm")) + "</span>" +
        LANGS.map(function (l) {
          return '<a class="btn small" target="_blank" rel="noopener" href="' + esc(waConfirmLink(b, b.client, l)) + '">' + l.toUpperCase() + "</a>";
        }).join("") + "</div>" : "") +
      '<div class="history" id="historyBox"></div>' +
      (!canEdit(b) ? '<p class="hint" style="margin-top:12px">' + esc(t("noLongerEditable")) + "</p>" : "");

    var acts = "";
    if (canEdit(b)) {
      if (b.status !== "cancelled") acts += '<button class="btn danger" data-act="cancel">' + esc(b.status === "pending" ? t("decline") : b.kind === "class" ? t("cancelSession") : t("cancelBooking")) + "</button>";
      if (b.status === "cancelled") acts += '<button class="btn" data-act="restore">' + esc(t("restore")) + "</button>";
    }
    acts += '<span class="spacer"></span><button class="btn" data-close>' + esc(t("close")) + "</button>";
    if (b.course) acts += '<button class="btn" data-act="course">' + esc(t("openCourse")) + "</button>";
    if (canEdit(b)) {
      if (b.status !== "cancelled" && b.kind !== "class") acts += '<button class="btn' + (b.status === "pending" && isAdmin() ? "" : " primary") + '" data-act="edit">' + esc(t("edit")) + "</button>";
      if (isAdmin() && b.status === "pending") acts += '<button class="btn primary" data-act="confirm">' + esc(t("confirm")) + "</button>";
    }
    $("#detailActions").innerHTML = acts;
    $("#detailDlg").showModal();
    loadHistory(b);
  }

  function loadHistory(b) {
    sb.from("booking_history").select("*").eq("booking_id", b.id).order("id").then(function (r) {
      var box = $("#historyBox");
      if (!box || detailB !== b || r.error || !r.data || !r.data.length) return;
      box.innerHTML = "<h3>" + esc(t("history")) + "</h3><ul>" + r.data.map(function (h) {
        // no person: the website created it, or the system released an unconfirmed request
        if (!h.changed_by && h.action === "cancelled") {
          return "<li>" + esc(t("h_expired")) + " <small>" + esc(fmtStamp(h.changed_at)) + "</small></li>";
        }
        var who = h.changed_by ? staffName(h.changed_by) : t("website"), what = "";
        if (h.action === "changed" && h.before && h.after) {
          var seen = {};
          what = ["court_id", "starts_at", "ends_at", "kind", "client_id", "trainer_id", "price", "notes", "status"]
            .filter(function (f) { return JSON.stringify(h.before[f]) !== JSON.stringify(h.after[f]); })
            .map(function (f) { return t("f_" + f); })
            .filter(function (w) { if (seen[w]) return false; seen[w] = 1; return true; }).join(", ");
        }
        return "<li>" + esc(who) + " " + esc(t("h_" + h.action)) + (what ? ": " + esc(what) : "") + " <small>" + esc(fmtStamp(h.changed_at)) + "</small></li>";
      }).join("") + "</ul>";
    });
  }

  $("#detailActions").addEventListener("click", function (e) {
    var a = e.target.closest("[data-act]");
    if (!a || !detailB) return;
    var b = detailB, act = a.getAttribute("data-act");
    if (act === "edit") { $("#detailDlg").close(); return openBookingForm(b); }
    if (act === "course") {
      $("#detailDlg").close();
      return loadCourses().then(function () { openCourse(courseById(b.course_id)); });
    }
    // a website lesson or trial arrives without a trainer: choose one in the form, which saves it as confirmed
    if (act === "confirm" && b.kind !== "court" && !b.trainer_id) {
      $("#detailDlg").close();
      openBookingForm(b);
      $("#fStatus").value = "confirmed";
      $("#fTrainer").focus();
      return showErr($("#bookingError"), t("pickTrainerToConfirm"));
    }
    var pendingNow = b.status === "pending";
    var go = act === "cancel"
      ? ask(pendingNow ? t("confirmDecline", b.ref) : t("confirmCancel", b.ref), pendingNow ? t("decline") : t("cancelBooking"), t("keep"), true)
      : Promise.resolve(true);
    go.then(function (yes) {
      if (!yes) return;
      var status = act === "cancel" ? "cancelled" : "confirmed";
      a.disabled = true;
      setStatus(b.id, status).then(function (msg) {
        a.disabled = false;
        if (msg) return toast(msg);
        $("#detailDlg").close();
        if (act === "cancel") {
          // a few seconds to take it back (trainers may undo their own cancellation for 10 minutes)
          toast(t("cancelledMsg"), t("undo"), function () {
            setStatus(b.id, b.status).then(function (m2) { toast(m2 || t("restoredMsg")); refresh(); });   // back to what it was
          });
        } else if (act === "confirm") {
          var link = waConfirmLink(b, b.client, lang);   // tell the client it's confirmed
          if (link) toast(t("confirmedMsg"), t("sendWa"), function () { window.open(link, "_blank", "noopener"); });
          else toast(t("confirmedMsg"));
        } else toast(t("restoredMsg"));
        refresh();
      });
    });
  });

  // change a booking's status; resolves null when it worked, or a message saying why not
  function setStatus(id, status) {
    return sb.from("bookings").update({ status: status }).eq("id", id).select("id").then(function (r) {
      if (r.error) return errText(r.error);
      return r.data && r.data.length ? null : t("e_notAllowed");
    });
  }

  /* ---------- booking form ---------- */
  var editing = null, pickedClient = null, priceTouched = false;

  function fillDurations() {
    $("#fDur").innerHTML = DURATIONS.map(function (d) { return '<option value="' + d + '">' + esc(t("dur", d)) + "</option>"; }).join("");
    var starts = "";
    for (var m = CLUB.open; m < CLUB.close; m += 30) starts += '<option value="' + m + '">' + hm(m) + "</option>";
    $("#fStart").innerHTML = starts;
    var courts = "";
    for (var c = 1; c <= CLUB.courts; c++) courts += '<option value="' + c + '">' + esc(t("courtN", c)) + "</option>";
    $("#fCourt").innerHTML = courts;
  }
  function fillTrainers(selected) {
    var opts = '<option value="">' + esc(t("noTrainer")) + "</option>";
    staff.filter(function (s) { return s.active || s.id === selected; }).forEach(function (s) {
      opts += '<option value="' + s.id + '">' + esc(s.full_name) + (s.id === me.id ? " (" + esc(t("you")) + ")" : "") + "</option>";
    });
    $("#fTrainer").innerHTML = opts;
    $("#fTrainer").value = selected || "";
  }
  function kindNow() { return $("#bookingForm").querySelector("input[name=kind]:checked").value; }

  function openBookingForm(b, at) {
    editing = b;
    pickedClient = b && b.client ? b.client : (at && at.client) || null;
    priceTouched = !!b;
    var f = $("#bookingForm");
    $("#bookingDlgTitle").textContent = b ? t("editBookingTitle") + " " + b.ref : t("newBookingTitle");
    showErr($("#bookingError"), "");
    var sp = b ? span(b) : null;
    f.querySelector('input[name=kind][value="' + (b ? b.kind : "court") + '"]').checked = true;
    $("#fDate").value = b ? sp.day : day;
    $("#fStart").value = String(b ? sp.s : at.start);
    var dur = b ? sp.e - sp.s : 60;
    if (DURATIONS.indexOf(dur) < 0) $("#fDur").insertAdjacentHTML("beforeend", '<option value="' + dur + '">' + esc(t("dur", dur)) + "</option>");
    $("#fDur").value = String(dur);
    $("#fCourt").value = String(b ? b.court_id : at.court);
    fillTrainers(b ? b.trainer_id : null);
    $("#fPrice").value = b && b.price != null ? Number(b.price) : "";
    $("#fNotes").value = b ? b.notes || "" : "";
    $("#statusField").hidden = !(isAdmin() && b && b.status === "pending");
    if (b) $("#fStatus").value = b.status === "pending" ? "pending" : "confirmed";
    $("#clientSearch").value = ""; $("#clientResults").innerHTML = "";
    $("#ncName").value = ""; $("#ncPhone").value = "";
    setClientMode(pickedClient ? "picked" : "search");
    // an existing booking keeps a hand-set price; a standard price follows changes to time and length
    priceTouched = !!b && b.price != null && Number(b.price) !== suggestedPrice();
    onKindChange();
    busyCache = {};
    renderChips();
    loadRecent();
    renderRecent();
    $("#bookingDlg").showModal();
    $("#bookingDlg .body").scrollTop = 0;
    scrollToChosenTime();
  }
  function scrollToChosenTime() {   // show the chosen time, not 07:00
    var box = $("#startChips"), on = $("#startChips .chip.on");
    if (on) box.scrollTop += on.getBoundingClientRect().top - box.getBoundingClientRect().top - 50;
  }

  function setClientMode(mode) {
    $("#clientPicked").hidden = mode !== "picked";
    $("#clientSearchBox").hidden = mode !== "search";
    $("#clientNewBox").hidden = mode !== "new";
    if (mode === "picked") $("#clientPickedText").textContent = pickedClient.full_name + (pickedClient.phone ? " · " + pickedClient.phone : "");
  }
  $("#clientClear").addEventListener("click", function () { pickedClient = null; setClientMode("search"); $("#clientSearch").focus(); });
  function startNewClient() {
    setClientMode("new");
    var q = $("#clientSearch").value.trim();
    $("#ncName").value = ""; $("#ncPhone").value = "";
    if (q) { if (/^[+\d][\d ()-]*$/.test(q)) $("#ncPhone").value = q; else $("#ncName").value = q; }
    ($("#ncName").value ? $("#ncPhone") : $("#ncName")).focus();
  }
  $("#clientNewBtn").addEventListener("click", startNewClient);
  $("#clientNewCancel").addEventListener("click", function () { setClientMode("search"); });

  var searchTimer, searchSeq = 0, results = [];
  $("#clientSearch").addEventListener("input", function () {
    clearTimeout(searchTimer);
    var q = this.value.trim().replace(/[,()%*\\"]/g, " ").replace(/\s+/g, " ").trim();
    if (q.length < 2) { $("#clientResults").innerHTML = ""; return; }
    searchTimer = setTimeout(function () {
      var seq = ++searchSeq, digits = q.replace(/\D/g, "").replace(/^(90|0)/, "");
      var or = 'full_name.ilike."*' + q + '*"' + (digits.length >= 3 ? ",phone_digits.ilike.*" + digits + "*" : "");
      sb.from("clients").select("id, full_name, phone").or(or).order("full_name").limit(8).then(function (r) {
        if (seq !== searchSeq) return;
        results = r.data || [];
        $("#clientResults").innerHTML = results.map(function (c, i) {
          return '<button type="button" role="option" data-i="' + i + '">' + esc(c.full_name) + (c.phone ? "<small>" + esc(c.phone) + "</small>" : "") + "</button>";
        }).join("") + '<button type="button" role="option" data-new class="add-new">' + esc(t("newClientNamed", q)) + "</button>";
      });
    }, 220);
  });
  $("#clientResults").addEventListener("click", function (e) {
    if (e.target.closest("[data-new]")) return startNewClient();
    var b = e.target.closest("[data-i]");
    if (!b) return;
    pickedClient = results[+b.getAttribute("data-i")];
    setClientMode("picked");
  });

  /* recent clients: one tap instead of typing */
  var recentCache = null, recentAt = 0;
  function loadRecent() {
    if (recentCache && Date.now() - recentAt < 60000) return renderRecent();
    sb.from("bookings").select("created_at, client:clients(id, full_name, phone)").not("client_id", "is", null)
      .order("created_at", { ascending: false }).limit(40).then(function (r) {
        var seen = {}, list = [];
        (r.data || []).forEach(function (x) {
          if (x.client && !seen[x.client.id] && list.length < 6) { seen[x.client.id] = 1; list.push(x.client); }
        });
        recentCache = list; recentAt = Date.now();
        renderRecent();
      });
  }
  function renderRecent() {
    var box = $("#recentClients");
    var show = !!(recentCache && recentCache.length && !pickedClient && !$("#clientSearch").value.trim());
    box.hidden = !show;
    if (!show) return;
    box.innerHTML = "<span>" + esc(t("recent")) + "</span>" + recentCache.map(function (c, i) {
      return '<button type="button" class="chip" data-r="' + i + '">' + esc(c.full_name) + "</button>";
    }).join("");
  }
  $("#recentClients").addEventListener("click", function (e) {
    var b = e.target.closest("[data-r]");
    if (!b) return;
    pickedClient = recentCache[+b.getAttribute("data-r")];
    setClientMode("picked");
  });
  $("#clientSearch").addEventListener("input", renderRecent);
  $("#clientClear").addEventListener("click", renderRecent);

  /* court, start time and length as buttons; anything that would clash with a booking is greyed out */
  var busyCache = {};
  function busyList(k) {
    var src = k === day ? dayBookings : busyCache[k];
    if (!src) return null;
    return src.filter(function (b) { return b.status !== "cancelled" && !(editing && b.id === editing.id); })
      .map(function (b) { var sp = span(b); return { c: b.court_id, s: sp.s, e: sp.e }; });
  }
  function loadBusy(k) {
    if (!k || k === day || busyCache.hasOwnProperty(k)) return;
    busyCache[k] = null;
    sb.from("bookings").select("id, court_id, starts_at, ends_at, status")
      .gte("starts_at", iso(k, 0)).lt("starts_at", iso(k, 1440)).then(function (r) {
        busyCache[k] = r.data || [];
        if ($("#bookingDlg").open && $("#fDate").value === k) renderChips();
      });
  }
  function isFree(busy, c, s, e) { return !busy.some(function (x) { return x.c === c && x.s < e && x.e > s; }); }

  function renderChips() {
    var k = $("#fDate").value, court = +$("#fCourt").value, start = +$("#fStart").value, dur = +$("#fDur").value;
    var busy = busyList(k);
    if (!busy) { loadBusy(k); busy = []; }
    var today = todayKey(), nowM = k < today ? 1440 : k === today ? minOf(new Date()) : -1;
    var hideBefore = isAdmin() ? -1 : nowM;   // trainers don't see times that have passed; the admin sees them dimmed
    var html = "", c, m;

    for (c = 1; c <= CLUB.courts; c++) {
      var cFree = isFree(busy, c, start, start + dur);
      html += '<button type="button" class="chip' + (c === court ? " on" : "") + (cFree ? "" : " taken") + '" data-court="' + c + '"' +
        (!cFree && c !== court ? " disabled" : "") + ">" + esc(t("courtN", c)) + "</button>";
    }
    $("#courtChips").innerHTML = html;

    html = "";
    for (m = CLUB.open; m < CLUB.close; m += 30) {
      if (m < hideBefore && m !== start) continue;
      var mFree = m + dur <= CLUB.close && isFree(busy, court, m, m + dur);
      html += '<button type="button" class="chip' + (m === start ? " on" : "") + (mFree ? "" : " taken") + (m % 60 ? " half" : "") + (m + 30 <= nowM ? " past" : "") + '" data-m="' + m + '"' +
        (!mFree && m !== start ? " disabled" : "") + ">" + hm(m) + "</button>";
    }
    $("#startChips").innerHTML = html || '<p class="hint">' + esc(t("dayOver")) + "</p>";

    html = "";
    $$("#fDur option").forEach(function (o) {
      var d = +o.value, dFree = start + d <= CLUB.close && isFree(busy, court, start, start + d);
      html += '<button type="button" class="chip' + (d === dur ? " on" : "") + (dFree ? "" : " taken") + '" data-d="' + d + '"' +
        (!dFree && d !== dur ? " disabled" : "") + ">" + esc(t("dur", d)) + "</button>";
    });
    $("#durChips").innerHTML = html;

    // the chosen combination clashes: say which courts are free instead
    var note = $("#slotNote");
    if (start + dur > CLUB.close) { note.textContent = t("e_hours"); note.hidden = false; }
    else if (!isFree(busy, court, start, start + dur)) {
      var freeCourts = [];
      for (c = 1; c <= CLUB.courts; c++) if (isFree(busy, c, start, start + dur)) freeCourts.push(c);
      note.textContent = t("courtTaken", t("courtN", court), freeCourts);
      note.hidden = false;
    } else note.hidden = true;
  }

  function pick(selectId, value) {
    var s = $(selectId); s.value = String(value);
    s.dispatchEvent(new Event("change"));   // keeps the suggested price up to date
    renderChips();
  }
  $("#courtChips").addEventListener("click", function (e) { var b = e.target.closest("[data-court]"); if (b && !b.disabled) pick("#fCourt", b.getAttribute("data-court")); });
  $("#startChips").addEventListener("click", function (e) { var b = e.target.closest("[data-m]"); if (b && !b.disabled) pick("#fStart", b.getAttribute("data-m")); });
  $("#durChips").addEventListener("click", function (e) { var b = e.target.closest("[data-d]"); if (b && !b.disabled) pick("#fDur", b.getAttribute("data-d")); });
  $("#fDate").addEventListener("change", renderChips);

  /* WhatsApp confirmation: opens the chat with a ready message in the chosen language */
  function tl(l, k) {
    var v = T[l][k] != null ? T[l][k] : T.en[k];
    return typeof v === "function" ? v.apply(null, Array.prototype.slice.call(arguments, 2)) : v;
  }
  function waConfirmLink(b, client, l) {
    var wa = waLink(client && client.phone);
    if (!wa) return null;
    var sp = span(b), loc = tl(l, "locale");
    var date = new Date(sp.day + "T12:00:00Z").toLocaleDateString(loc, { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
    var first = String(client.full_name).trim().split(/\s+/)[0];
    var msg = tl(l, "waMsg", first, date, hm(sp.s), hm(sp.e), tl(l, "courtN", b.court_id), tl(l, "kind_" + b.kind).toLocaleLowerCase(loc), b.ref);
    return wa + "?text=" + encodeURIComponent(msg);
  }

  function suggestedPrice() {
    var kind = kindNow(), start = +$("#fStart").value, dur = +$("#fDur").value, sum = 0;
    if (kind === "trial") return 0;
    for (var m = start; m < start + dur; m += 30) sum += (m >= CLUB.peakFrom ? CLUB.pricePeak : CLUB.priceDay) / 2;
    if (kind === "lesson") sum += CLUB.coachPerHour * dur / 60;
    return Math.round(sum);
  }
  function onKindChange() {
    var kind = kindNow();
    if (!editing && kind !== "court" && !$("#fTrainer").value && !isAdmin()) $("#fTrainer").value = me.id;
    $("#whoHint").hidden = kind !== "court";
    if (!priceTouched) $("#fPrice").value = suggestedPrice();
  }
  $("#kindSeg").addEventListener("change", onKindChange);
  ["#fStart", "#fDur"].forEach(function (s) { $(s).addEventListener("change", function () { if (!priceTouched) $("#fPrice").value = suggestedPrice(); }); });
  $("#fPrice").addEventListener("input", function () { priceTouched = true; });

  $("#bookingForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("#bookingError"); showErr(err, "");
    var kind = kindNow(), k = $("#fDate").value, start = +$("#fStart").value, dur = +$("#fDur").value;
    var trainer = $("#fTrainer").value || null, priceRaw = $("#fPrice").value;
    var newClient = !$("#clientNewBox").hidden;
    // a name typed in the search box but not picked: offer it as a new client instead of refusing
    if (!pickedClient && !newClient && $("#clientSearch").value.trim().length >= 2) {
      startNewClient();
      return showErr(err, t("checkNewClient"));
    }
    if (!k) return showErr(err, t("e_hours"));
    if (start + dur > CLUB.close) return showErr(err, t("e_hours"));
    var finalStatus = !$("#statusField").hidden ? $("#fStatus").value : editing ? editing.status : "confirmed";
    if (kind !== "court" && !trainer && finalStatus === "confirmed") return showErr(err, t("e_trainer"));
    if (kind !== "court" && !pickedClient && !newClient) return showErr(err, t("e_client"));
    if (!pickedClient && !newClient && !trainer) return showErr(err, t("e_person"));
    if (!isAdmin() && new Date(iso(k, start)) < new Date()) return showErr(err, t("e_past"));
    if (priceRaw !== "" && !(+priceRaw >= 0)) return showErr(err, t("e_price"));
    var nc = null;
    if (newClient) {
      nc = { full_name: $("#ncName").value.trim(), phone: $("#ncPhone").value.trim() || null };
      if (nc.full_name.length < 2) return showErr(err, t("e_name"));
      if (nc.phone && !/^\+?[0-9 ()-]{7,20}$/.test(nc.phone)) return showErr(err, t("e_phone"));
    }
    var save = $("#bookingSave"); save.disabled = true;
    var clientStep = nc
      ? sb.from("clients").insert(nc).select("id, full_name, phone").single().then(function (r) {
          if (r.error) throw r.error;
          pickedClient = r.data; setClientMode("picked");
          return r.data.id;
        })
      : Promise.resolve(pickedClient ? pickedClient.id : null);

    clientStep.then(function (clientId) {
      var row = {
        kind: kind, court_id: +$("#fCourt").value,
        starts_at: iso(k, start), ends_at: iso(k, start + dur),
        client_id: clientId, trainer_id: trainer,
        price: priceRaw === "" ? null : +priceRaw,
        notes: $("#fNotes").value.trim() || null
      };
      if (!$("#statusField").hidden) row.status = $("#fStatus").value;
      var q = editing ? sb.from("bookings").update(row).eq("id", editing.id) : sb.from("bookings").insert(row);
      return q.select("*");
    }).then(function (r) {
      save.disabled = false;
      if (r.error) return showErr(err, errText(r.error));
      if (!r.data || !r.data.length) return showErr(err, t("e_notAllowed"));
      $("#bookingDlg").close();
      var link = waConfirmLink(r.data[0], pickedClient, lang);
      if (link) toast(t("saved"), t("sendWa"), function () { window.open(link, "_blank", "noopener"); });
      else toast(t("saved"));
      if (view === "day" && k !== day) day = k;
      refresh();
    }).catch(function (e2) { save.disabled = false; showErr(err, errText(e2)); });
  });

  /* ---------- clients ---------- */
  var clientRows = [], clientsSeq = 0, clientsTimer;
  $("#clientsSearch").addEventListener("input", function () {
    clearTimeout(clientsTimer);
    clientsTimer = setTimeout(loadClients, 220);
  });

  function loadClients() {
    var seq = ++clientsSeq, list = $("#clientsList");
    var q = $("#clientsSearch").value.trim().replace(/[,()%*\\"]/g, " ").replace(/\s+/g, " ").trim();
    var refQ = /^n?-?\s*\d{3,}$/i.test(q) ? "N-" + q.replace(/\D/g, "") : null;   // "1002" or "N-1002"
    var digits = q.replace(/\D/g, "").replace(/^(90|0)/, "");
    var cq = sb.from("clients").select("id, full_name, phone, notes").order("full_name").limit(100);
    if (q.length >= 2) cq = cq.or('full_name.ilike."*' + q + '*"' + (digits.length >= 3 ? ",phone_digits.ilike.*" + digits + "*" : ""));
    var bq = refQ ? sb.from("bookings").select("*, client:clients(id, full_name, phone), course:courses(id, name)").eq("ref", refQ).limit(1) : Promise.resolve({ data: [] });
    if (!list.children.length) list.innerHTML = '<p class="empty">' + esc(t("loading")) + "</p>";
    Promise.all([cq, bq]).then(function (rs) {
      if (seq !== clientsSeq) return;
      if (rs[0].error) { list.innerHTML = '<p class="notice error">' + esc(errText(rs[0].error)) + "</p>"; return; }
      clientRows = rs[0].data || [];
      var hit = (rs[1].data || [])[0], html = "";
      if (hit) {
        clientRefHit = hit;
        var sp = span(hit);
        html += '<button type="button" class="item clickable ref-hit" data-ref="1"><div class="main"><b>' + esc(t("ref") + " " + hit.ref) + "</b><small>" +
          esc(fmtDay(sp.day) + ", " + hm(sp.s) + "–" + hm(sp.e) + " · " + t("courtN", hit.court_id) + " · " + whoOf(hit)) + "</small></div></button>";
      }
      html += clientRows.map(function (c, i) {
        return '<button type="button" class="item clickable" data-i="' + i + '"><span class="avatar" aria-hidden="true">' + esc(initials(c.full_name)) + "</span>" +
          '<div class="main"><b>' + esc(c.full_name) + "</b><small>" + esc(c.phone || t("noPhone")) + (c.notes ? " · " + esc(c.notes.split("\n")[0].slice(0, 60)) : "") + "</small></div></button>";
      }).join("");
      list.innerHTML = html || '<p class="empty">' + esc(q ? t("noClientsFound") : t("noClients")) + "</p>";
    });
  }
  var clientRefHit = null;
  function initials(name) { return String(name || "?").trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join("").toUpperCase(); }
  $("#clientsList").addEventListener("click", function (e) {
    if (e.target.closest("[data-ref]")) return openDetail(clientRefHit);
    var it = e.target.closest("[data-i]");
    if (it) openClient(clientRows[+it.getAttribute("data-i")]);
  });

  var openC = null, clientBookingRows = [];
  function openClient(c) {
    openC = c;
    $("#clientDlgTitle").textContent = c.full_name;
    $("#cName").value = c.full_name; $("#cPhone").value = c.phone || ""; $("#cNotes").value = c.notes || "";
    showErr($("#clientError"), "");
    var wa = waLink(c.phone);
    $("#clientContact").innerHTML = c.phone
      ? '<a class="btn small" href="tel:' + esc(c.phone.replace(/[^\d+]/g, "")) + '">' + esc(t("call")) + "</a>" +
        (wa ? '<a class="btn small" href="' + wa + '" target="_blank" rel="noopener">' + esc(t("whatsapp")) + "</a>" : "")
      : "";
    $("#clientBookings").innerHTML = '<p class="hint">' + esc(t("loading")) + "</p>";
    $("#clientDlg").showModal();
    sb.from("bookings").select("*, client:clients(id, full_name, phone), course:courses(id, name)").eq("client_id", c.id)
      .order("starts_at", { ascending: false }).limit(60).then(function (r) {
        if (openC !== c) return;
        clientBookingRows = r.data || [];
        var now = new Date(), up = clientBookingRows.filter(function (b) { return new Date(b.ends_at) >= now; }).reverse();
        var past = clientBookingRows.filter(function (b) { return new Date(b.ends_at) < now; });
        var row = function (b) {
          var sp = span(b);
          return '<button type="button" class="item clickable' + (b.status === "cancelled" ? " off" : "") + '" data-id="' + b.id + '"><div class="main"><b>' +
            esc(fmtDay(sp.day, { weekday: "short", day: "numeric", month: "short" }) + ", " + hm(sp.s) + "–" + hm(sp.e)) + "</b><small>" +
            '<span class="pill ' + b.kind + '">' + esc(t("kind_" + b.kind)) + "</span> " + esc(t("courtN", b.court_id)) +
            (b.trainer_id ? " · " + esc(staffName(b.trainer_id)) : "") +
            (b.status === "cancelled" ? ' <span class="pill cancelled">' + esc(t("st_cancelled")) + "</span>" : "") + "</small></div></button>";
        };
        var visits = past.filter(function (b) { return b.status !== "cancelled"; }).length;
        $("#clientBookings").innerHTML =
          "<h3>" + esc(t("upcoming")) + "</h3>" + (up.length ? up.map(row).join("") : '<p class="hint">' + esc(t("noneYet")) + "</p>") +
          "<h3>" + esc(t("pastVisits", visits)) + "</h3>" + (past.length ? past.slice(0, 20).map(row).join("") : '<p class="hint">' + esc(t("noneYet")) + "</p>");
      });
  }
  $("#clientBookings").addEventListener("click", function (e) {
    var it = e.target.closest("[data-id]");
    if (!it) return;
    var b = clientBookingRows.find(function (x) { return String(x.id) === it.getAttribute("data-id"); });
    $("#clientDlg").close();
    openDetail(b);
  });
  $("#clientBookBtn").addEventListener("click", function () {
    var c = openC;
    $("#clientDlg").close();
    if (view !== "day") setView("day");
    newBookingNow(c);
  });
  $("#clientForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("#clientError"), name = $("#cName").value.trim(), phone = $("#cPhone").value.trim() || null;
    if (name.length < 2) return showErr(err, t("e_name"));
    if (phone && !/^\+?[0-9 ()-]{7,20}$/.test(phone)) return showErr(err, t("e_phone"));
    sb.from("clients").update({ full_name: name, phone: phone, notes: $("#cNotes").value.trim() || null }).eq("id", openC.id).select("id").then(function (r) {
      if (r.error || !r.data || !r.data.length) return showErr(err, r.error ? errText(r.error) : t("e_notAllowed"));
      $("#clientDlg").close();
      toast(t("staffSaved"));
      recentCache = null;
      loadClients();
    });
  });

  /* ---------- keyboard shortcuts (desktop): N new booking, T today, ← → day, / search clients ---------- */
  document.addEventListener("keydown", function (e) {
    if (!me || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
    var tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable) return;
    var k = e.key;
    if (k === "/") { e.preventDefault(); setView("clients"); $("#clientsSearch").focus(); return; }
    if (k === "n" || k === "N") { e.preventDefault(); if (view !== "day") setView("day"); newBookingNow(); return; }
    if (view !== "day") return;
    if (k === "t" || k === "T") goDay(todayKey());
    else if (k === "ArrowLeft") $("#prevDay").click();
    else if (k === "ArrowRight") $("#nextDay").click();
  });

  /* ---------- courses and monthly payments ---------- */
  var courses = [], courseSlots = [], courseStudents = [], coursePays = [];
  var courseView = "list", payMonthKey = todayKey().slice(0, 8) + "01";

  function dowName(d, style) { return new Date(Date.UTC(2024, 0, d, 12)).toLocaleDateString(t("locale"), { weekday: style || "short", timeZone: "UTC" }); }  // 1 Jan 2024 was a Monday
  function monthAdd(mk, n) { var d = new Date(mk + "T12:00:00Z"); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); }
  function monthEnd(mk) { return addDays(monthAdd(mk, 1), -1); }
  function monthLabel(mk, l) { return new Date(mk + "T12:00:00Z").toLocaleDateString(tl(l || lang, "locale"), { month: "long", year: "numeric", timeZone: "UTC" }); }
  function activeIn(en, mk) { return en.joined_on <= monthEnd(mk) && (!en.left_on || en.left_on >= mk); }
  function courseById(id) { return courses.find(function (c) { return c.id === id; }); }
  function feeOf(en) { var c = courseById(en.course_id); return en.fee != null ? Number(en.fee) : c ? Number(c.monthly_fee) : 0; }
  function seesPayments(c) { return isAdmin() || (c && c.trainer_id === me.id); }
  function canManageStudents(c) { return isAdmin() || (c && c.trainer_id === me.id); }
  function slotsOf(cid) { return courseSlots.filter(function (s) { return s.course_id === cid; }).sort(function (a, b) { return a.weekday - b.weekday || a.start_min - b.start_min; }); }
  function scheduleText(cid) {
    var ss = slotsOf(cid);
    return ss.length ? ss.map(function (s) { return dowName(s.weekday) + " " + hm(s.start_min) + "–" + hm(s.end_min) + " · " + t("courtN", s.court_id); }).join(" · ") : t("noSchedule");
  }
  function money(n) { return "₺" + Number(n || 0).toLocaleString(t("locale")); }
  function payOf(en) { return coursePays.find(function (p) { return p.enrolment_id === en.id; }); }

  function loadCourses() {
    return Promise.all([
      sb.from("courses").select("*").order("name"),
      sb.from("course_slots").select("*"),
      sb.from("course_students").select("*, client:clients(id, full_name, phone), course:courses(id, name)").order("joined_on"),
      sb.from("course_payments").select("*").eq("month", payMonthKey)
    ]).then(function (rs) {
      var bad = rs.find(function (r) { return r.error; });
      if (bad) throw bad.error;
      courses = rs[0].data || []; courseSlots = rs[1].data || []; courseStudents = rs[2].data || []; coursePays = rs[3].data || [];
    });
  }
  function refreshCourses() {
    $("#courseListBox").innerHTML = courses.length ? $("#courseListBox").innerHTML : '<p class="empty">' + esc(t("loading")) + "</p>";
    loadCourses().then(renderCourses, function (err) {
      $("#courseListBox").innerHTML = '<p class="notice error">' + esc(errText(err)) + "</p>";
    });
  }

  $$("#courseSeg [data-cv]").forEach(function (b) {
    b.addEventListener("click", function () { courseView = b.getAttribute("data-cv"); renderCourses(); });
  });
  $("#payPrev").addEventListener("click", function () { payMonthKey = monthAdd(payMonthKey, -1); refreshCourses(); });
  $("#payNext").addEventListener("click", function () { payMonthKey = monthAdd(payMonthKey, 1); refreshCourses(); });

  function renderCourses() {
    $$("#courseSeg [data-cv]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-cv") === courseView)); });
    $("#courseListBox").hidden = courseView !== "list";
    $("#payBox").hidden = courseView !== "pay";
    $("#addCourseBtn").hidden = courseView !== "list";
    if (courseView === "list") renderCourseList(); else renderPayments();
  }

  function renderCourseList() {
    var list = courses.slice().sort(function (a, b) { return (b.active - a.active) || a.name.localeCompare(b.name); });
    $("#courseListBox").innerHTML = list.length ? list.map(function (c) {
      var studs = courseStudents.filter(function (en) { return en.course_id === c.id && activeIn(en, payMonthKey); });
      var paid = studs.filter(payOf).length;
      return '<button type="button" class="item clickable course-card' + (c.active ? "" : " off") + '" data-c="' + c.id + '">' +
        '<span class="avatar course" aria-hidden="true">' + esc(initials(c.name)) + "</span>" +
        '<div class="main"><b>' + esc(c.name) + (c.active ? "" : ' <span class="pill off">' + esc(t("inactive")) + "</span>") + "</b>" +
        "<small>" + esc(staffName(c.trainer_id)) + " · " + esc(scheduleText(c.id)) + "</small>" +
        "<small>" + esc(t("studentsN", studs.length)) + (c.max_students ? " / " + c.max_students : "") + " · " + esc(t("perMonth", money(c.monthly_fee))) +
        (seesPayments(c) && studs.length ? ' · <span class="' + (paid === studs.length ? "ok" : "due") + '">' + esc(t("paidOfN", monthLabel(payMonthKey).split(" ")[0], paid, studs.length)) + "</span>" : "") +
        "</small></div></button>";
    }).join("") : '<p class="empty">' + esc(t("noCourses")) + "</p>";
  }
  $("#courseListBox").addEventListener("click", function (e) {
    var b = e.target.closest("[data-c]");
    if (b) openCourse(courseById(+b.getAttribute("data-c")));
  });

  /* payments: one month, every student of every course you may see */
  function renderPayments() {
    $("#payMonth").textContent = monthLabel(payMonthKey);
    var mine = courses.filter(seesPayments), html = "", paidN = 0, allN = 0, paidSum = 0, dueSum = 0;
    mine.forEach(function (c) {
      var studs = courseStudents.filter(function (en) { return en.course_id === c.id && activeIn(en, payMonthKey); });
      if (!studs.length) return;
      html += "<h3>" + esc(c.name) + " <small>" + esc(staffName(c.trainer_id)) + "</small></h3>";
      studs.forEach(function (en) {
        var p = payOf(en), fee = feeOf(en), name = en.client ? en.client.full_name : "?";
        allN++;
        if (p) { paidN++; paidSum += Number(p.amount); } else dueSum += fee;
        var remind = !p && en.client && waLink(en.client.phone) ? reminderLink(en, c, fee) : null;
        html += '<div class="item pay-row' + (p ? " is-paid" : "") + '"><div class="main"><b>' + esc(name) + "</b><small>" +
          (p ? '<span class="ok">✓ ' + esc(t("paidLine", money(p.amount), t("m_" + p.method), fmtDay(p.paid_on, { day: "numeric", month: "short" }))) + "</span>"
             : '<span class="due">' + esc(t("notPaid")) + "</span> · " + esc(money(fee))) +
          "</small></div><div class=\"actions\">" +
          (p ? (isAdmin() ? '<button class="btn small" data-unpay="' + p.id + '">' + esc(t("undoPaid")) + "</button>" : "")
             : (remind ? '<a class="btn small" target="_blank" rel="noopener" href="' + esc(remind) + '">' + esc(t("sendReminder")) + "</a>" : "") +
               (isAdmin() ? '<button class="btn small primary" data-pay="' + en.id + '">' + esc(t("markPaid")) + "</button>" : "")) +
          "</div></div>";
      });
    });
    $("#payList").innerHTML = html || '<p class="empty">' + esc(t("noStudentsMonth")) + "</p>";
    $("#paySummary").textContent = allN ? t("paySummary", paidN, allN, money(paidSum), money(dueSum)) : "";
  }

  function reminderLink(en, c, fee) {
    var l = lang, wa = waLink(en.client.phone);
    var first = String(en.client.full_name).trim().split(/\s+/)[0];
    return wa + "?text=" + encodeURIComponent(tl(l, "payReminder", first, c.name, monthLabel(payMonthKey, l), money(fee)));
  }

  var payFor = null;
  $("#payList").addEventListener("click", function (e) {
    var pb = e.target.closest("[data-pay]"), ub = e.target.closest("[data-unpay]");
    if (pb) {
      payFor = courseStudents.find(function (en) { return en.id === +pb.getAttribute("data-pay"); });
      $("#payDlgTitle").textContent = (payFor.client ? payFor.client.full_name : "") + " · " + monthLabel(payMonthKey);
      $("#pyAmount").value = feeOf(payFor);
      $("#payForm").querySelector('input[name=pym][value="cash"]').checked = true;
      $("#pyDate").value = todayKey();
      showErr($("#payError"), "");
      $("#payDlg").showModal();
    } else if (ub) {
      var p = coursePays.find(function (x) { return x.id === +ub.getAttribute("data-unpay"); });
      ask(t("confirmUndoPaid", money(p.amount)), t("undoPaid"), t("close"), true).then(function (yes) {
        if (!yes) return;
        sb.from("course_payments").delete().eq("id", p.id).select("id").then(function (r) {
          if (r.error || !r.data || !r.data.length) return toast(r.error ? errText(r.error) : t("e_notAllowed"));
          toast(t("staffSaved")); refreshCourses();
        });
      });
    }
  });
  $("#payForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var amount = $("#pyAmount").value, err = $("#payError");
    if (amount === "" || !(+amount >= 0)) return showErr(err, t("e_price"));
    var row = { enrolment_id: payFor.id, month: payMonthKey, amount: +amount,
      method: $("#payForm").querySelector("input[name=pym]:checked").value, paid_on: $("#pyDate").value || todayKey() };
    sb.from("course_payments").insert(row).select("id").then(function (r) {
      if (r.error) return showErr(err, /unique|duplicate/i.test(r.error.message) ? t("alreadyPaid") : errText(r.error));
      $("#payDlg").close();
      toast(t("paidSaved"));
      refreshCourses();
    });
  });

  /* course window: details, weekly schedule, students */
  var openCo = null, slotRows = [];
  $("#addCourseBtn").addEventListener("click", function () { openCourse(null); });

  function fillCourseTrainers(selected) {
    $("#coTrainer").innerHTML = staff.filter(function (s) { return s.active || s.id === selected; }).map(function (s) {
      return '<option value="' + s.id + '">' + esc(s.full_name) + "</option>";
    }).join("");
    if (selected) $("#coTrainer").value = selected;
  }
  function openCourse(c) {
    openCo = c;
    $("#courseDlgTitle").textContent = c ? c.name : t("newCourseTitle");
    $("#coName").value = c ? c.name : "";
    fillCourseTrainers(c ? c.trainer_id : (isAdmin() ? null : me.id));
    $("#coFee").value = c ? Number(c.monthly_fee) : "";
    $("#coStart").value = c ? c.starts_on : todayKey();
    $("#coEnd").value = c && c.ends_on ? c.ends_on : "";
    $("#coMax").value = c && c.max_students ? c.max_students : "";
    $("#coActive").checked = c ? c.active : true;
    $("#coNotes").value = c ? c.notes || "" : "";
    slotRows = c ? slotsOf(c.id).map(function (s) { return { weekday: s.weekday, start_min: s.start_min, end_min: s.end_min, court_id: s.court_id }; })
                 : [{ weekday: 1, start_min: 17 * 60, end_min: 18 * 60, court_id: 1 }];
    renderSlotRows();
    $("#courseFields").disabled = !isAdmin();
    showErr($("#courseError"), ""); $("#courseSyncNote").hidden = true;
    $("#coStudentsBox").hidden = !c;
    if (c) renderCourseStudents();
    $("#courseDlg").showModal();
    $("#courseDlg .body").scrollTop = 0;
  }

  function opts(from, to, step, sel, label) {
    var h = "";
    for (var v = from; v <= to; v += step) h += '<option value="' + v + '"' + (v === sel ? " selected" : "") + ">" + esc(label(v)) + "</option>";
    return h;
  }
  function renderSlotRows() {
    $("#coSlots").innerHTML = slotRows.map(function (s, i) {
      return '<div class="slot-row" data-i="' + i + '">' +
        '<select data-f="weekday" aria-label="' + esc(t("dayLbl")) + '">' + opts(1, 7, 1, s.weekday, function (d) { return dowName(d, "long"); }) + "</select>" +
        '<select data-f="start_min" aria-label="' + esc(t("start")) + '">' + opts(CLUB.open, CLUB.close - 30, 30, s.start_min, hm) + "</select>" +
        '<span class="dash">–</span>' +
        '<select data-f="end_min" aria-label="' + esc(t("endLbl")) + '">' + opts(CLUB.open + 30, CLUB.close, 30, s.end_min, hm) + "</select>" +
        '<select data-f="court_id" aria-label="' + esc(t("court")) + '">' + opts(1, CLUB.courts, 1, s.court_id, function (c) { return t("courtN", c); }) + "</select>" +
        '<button type="button" class="x admin-only" data-rm="' + i + '" aria-label="' + esc(t("removeDay")) + '">×</button></div>';
    }).join("") || '<p class="hint">' + esc(t("noSchedule")) + "</p>";
  }
  $("#coSlots").addEventListener("change", function (e) {
    var row = e.target.closest(".slot-row"), f = e.target.getAttribute("data-f");
    if (row && f) slotRows[+row.getAttribute("data-i")][f] = +e.target.value;
  });
  $("#coSlots").addEventListener("click", function (e) {
    var rm = e.target.closest("[data-rm]");
    if (rm) { slotRows.splice(+rm.getAttribute("data-rm"), 1); renderSlotRows(); }
  });
  $("#coAddSlot").addEventListener("click", function () {
    var last = slotRows[slotRows.length - 1];
    slotRows.push(last ? { weekday: Math.min(7, last.weekday + 2), start_min: last.start_min, end_min: last.end_min, court_id: last.court_id }
                       : { weekday: 1, start_min: 17 * 60, end_min: 18 * 60, court_id: 1 });
    renderSlotRows();
  });

  $("#courseForm").addEventListener("submit", function (e) {
    e.preventDefault();
    if (!isAdmin()) return;
    var err = $("#courseError"); showErr(err, ""); $("#courseSyncNote").hidden = true;
    var row = {
      name: $("#coName").value.trim(), trainer_id: $("#coTrainer").value,
      monthly_fee: $("#coFee").value === "" ? 0 : +$("#coFee").value,
      starts_on: $("#coStart").value || todayKey(), ends_on: $("#coEnd").value || null,
      max_students: $("#coMax").value ? +$("#coMax").value : null,
      active: $("#coActive").checked, notes: $("#coNotes").value.trim() || null
    };
    if (row.name.length < 2) return showErr(err, t("e_courseName"));
    if (!row.trainer_id) return showErr(err, t("e_trainer"));
    if (!(row.monthly_fee >= 0)) return showErr(err, t("e_price"));
    if (row.ends_on && row.ends_on < row.starts_on) return showErr(err, t("e_dates"));
    var badSlot = slotRows.find(function (s) { return s.end_min <= s.start_min || s.end_min - s.start_min > 240; });
    if (badSlot) return showErr(err, t("e_slots"));
    var btn = $("#coSave"); btn.disabled = true;
    var save = openCo ? sb.from("courses").update(row).eq("id", openCo.id).select("*").single() : sb.from("courses").insert(row).select("*").single();
    save.then(function (r) {
      if (r.error) throw r.error;
      var c = r.data;
      // the schedule is replaced as a whole, then the calendar is brought in line with it
      return sb.from("course_slots").delete().eq("course_id", c.id).then(function (d) {
        if (d.error) throw d.error;
        if (!slotRows.length) return null;
        return sb.from("course_slots").insert(slotRows.map(function (s) { return Object.assign({ course_id: c.id }, s); }));
      }).then(function (ins) {
        if (ins && ins.error) throw ins.error;
        return sb.rpc("course_sync", { p_course: c.id, p_weeks: 8 });
      }).then(function (sync) {
        if (sync.error) throw sync.error;
        return { c: c, res: sync.data || [] };
      });
    }).then(function (out) {
      btn.disabled = false;
      var made = out.res.filter(function (x) { return x.r_result === "created"; }).length;
      var clashes = out.res.filter(function (x) { return x.r_result === "clash"; });
      return loadCourses().then(function () {
        renderCourses();
        if (view === "day") loadDay();
        if (clashes.length) {
          openCourse(courseById(out.c.id));
          $("#courseSyncNote").textContent = t("clashesNote", clashes.map(function (x) {
            return fmtDay(x.r_day, { weekday: "short", day: "numeric", month: "short" }) + " " + hm(x.r_start) + " · " + t("courtN", x.r_court);
          }).join("; "));
          $("#courseSyncNote").hidden = false;
        } else {
          $("#courseDlg").close();
          toast(t("courseSaved", made));
        }
      });
    }).catch(function (e2) { btn.disabled = false; showErr(err, errText(e2)); });
  });

  function renderCourseStudents() {
    var c = openCo, now = courseStudents.filter(function (en) { return en.course_id === c.id && !en.left_on; });
    var gone = courseStudents.filter(function (en) { return en.course_id === c.id && en.left_on; }).length;
    var can = canManageStudents(c), sees = seesPayments(c), thisMonth = todayKey().slice(0, 8) + "01";
    $("#coStudentsTitle").textContent = t("studentsN", now.length) + (c.max_students ? " / " + c.max_students : "");
    $("#coStudents").innerHTML = now.map(function (en) {
      var p = sees && thisMonth === payMonthKey ? payOf(en) : null;
      return '<div class="item"><div class="main"><b>' + esc(en.client ? en.client.full_name : "?") + "</b><small>" +
        esc((en.client && en.client.phone) || t("noPhone")) + " · " + esc(t("joined", fmtDay(en.joined_on, { day: "numeric", month: "short", year: "numeric" }))) +
        (sees && thisMonth === payMonthKey ? ' · <span class="' + (p ? "ok" : "due") + '">' + esc(p ? t("paidShort") : t("notPaid")) + "</span>" : "") +
        "</small></div>" + (can ? '<div class="actions"><button type="button" class="btn small danger" data-leave="' + en.id + '">' + esc(t("removeStudent")) + "</button></div>" : "") + "</div>";
    }).join("") + (gone ? '<p class="hint">' + esc(t("leftN", gone)) + "</p>" : "") + (now.length ? "" : '<p class="hint">' + esc(t("noStudents")) + "</p>");
    $("#coAddStudent").hidden = !can || !c.active;
    $("#coStudentSearch").value = ""; $("#coStudentResults").innerHTML = ""; $("#coNewClient").hidden = true;
  }

  $("#coStudents").addEventListener("click", function (e) {
    var b = e.target.closest("[data-leave]");
    if (!b) return;
    var en = courseStudents.find(function (x) { return x.id === +b.getAttribute("data-leave"); });
    ask(t("confirmRemoveStudent", en.client ? en.client.full_name : "", openCo.name), t("removeStudent"), t("close"), true).then(function (yes) {
      if (!yes) return;
      sb.from("course_students").update({ left_on: todayKey() }).eq("id", en.id).select("id").then(function (r) {
        if (r.error || !r.data || !r.data.length) return toast(r.error ? errText(r.error) : t("e_notAllowed"));
        loadCourses().then(function () { renderCourseStudents(); renderCourses(); });
      });
    });
  });

  var stTimer, stSeq = 0, stResults = [];
  $("#coStudentSearch").addEventListener("input", function () {
    clearTimeout(stTimer);
    var q = this.value.trim().replace(/[,()%*\\"]/g, " ").replace(/\s+/g, " ").trim();
    $("#coNewClient").hidden = true;
    if (q.length < 2) { $("#coStudentResults").innerHTML = ""; return; }
    stTimer = setTimeout(function () {
      var seq = ++stSeq, digits = q.replace(/\D/g, "").replace(/^(90|0)/, "");
      sb.from("clients").select("id, full_name, phone").or('full_name.ilike."*' + q + '*"' + (digits.length >= 3 ? ",phone_digits.ilike.*" + digits + "*" : ""))
        .order("full_name").limit(8).then(function (r) {
          if (seq !== stSeq) return;
          stResults = r.data || [];
          $("#coStudentResults").innerHTML = stResults.map(function (c, i) {
            return '<button type="button" data-i="' + i + '">' + esc(c.full_name) + (c.phone ? "<small>" + esc(c.phone) + "</small>" : "") + "</button>";
          }).join("") + '<button type="button" data-new class="add-new">' + esc(t("newClientNamed", q)) + "</button>";
        });
    }, 220);
  });
  $("#coStudentResults").addEventListener("click", function (e) {
    if (e.target.closest("[data-new]")) {
      var q = $("#coStudentSearch").value.trim();
      $("#coNcName").value = /^[+\d][\d ()-]*$/.test(q) ? "" : q;
      $("#coNcPhone").value = /^[+\d][\d ()-]*$/.test(q) ? q : "";
      $("#coStudentResults").innerHTML = "";
      $("#coNewClient").hidden = false;
      return ($("#coNcName").value ? $("#coNcPhone") : $("#coNcName")).focus();
    }
    var b = e.target.closest("[data-i]");
    if (b) enrol(stResults[+b.getAttribute("data-i")].id);
  });
  $("#coNcAdd").addEventListener("click", function () {
    var nc = { full_name: $("#coNcName").value.trim(), phone: $("#coNcPhone").value.trim() || null };
    if (nc.full_name.length < 2) return showErr($("#courseError"), t("e_name"));
    if (nc.phone && !/^\+?[0-9 ()-]{7,20}$/.test(nc.phone)) return showErr($("#courseError"), t("e_phone"));
    sb.from("clients").insert(nc).select("id").single().then(function (r) {
      if (r.error) return showErr($("#courseError"), errText(r.error));
      enrol(r.data.id);
    });
  });
  function enrol(clientId) {
    var c = openCo, err = $("#courseError");
    var count = courseStudents.filter(function (en) { return en.course_id === c.id && !en.left_on; }).length;
    if (c.max_students && count >= c.max_students) return showErr(err, t("courseFull"));
    sb.from("course_students").insert({ course_id: c.id, client_id: clientId }).select("id").then(function (r) {
      if (r.error) return showErr(err, /course_students_once|duplicate|unique/i.test(r.error.message) ? t("alreadyInCourse") : errText(r.error));
      showErr(err, "");
      recentCache = null;
      loadCourses().then(function () { renderCourseStudents(); renderCourses(); toast(t("studentAdded")); });
    });
  }

  /* ---------- staff (admin) ---------- */
  function renderStaff() {
    if (!isAdmin()) return;
    $("#staffList").innerHTML = staff.map(function (s) {
      var self = s.id === me.id;
      return '<div class="item' + (s.active ? "" : " off") + '"><div class="main"><b>' + esc(s.full_name) +
        (self ? " (" + esc(t("you")) + ")" : "") + "</b><small>" +
        '<span class="pill ' + (s.role === "admin" ? "admin" : "") + '">' + esc(t("role_" + s.role)) + "</span> " +
        (s.active ? "" : '<span class="pill off">' + esc(t("off")) + "</span> ") + esc(s.phone || "") + "</small></div>" +
        '<div class="actions">' +
        '<button class="btn" data-sact="edit" data-id="' + s.id + '">' + esc(t("editStaff")) + "</button>" +
        '<button class="btn" data-sact="pw" data-id="' + s.id + '">' + esc(t("setPassword")) + "</button>" +
        (self ? "" : '<button class="btn' + (s.active ? " danger" : "") + '" data-sact="' + (s.active ? "off" : "on") + '" data-id="' + s.id + '">' +
          esc(s.active ? t("switchOff") : t("switchOn")) + "</button>") +
        "</div></div>";
    }).join("");
  }

  function callAdmin(body) {
    return sb.functions.invoke("staff-admin", { body: body }).then(function (r) {
      if (!r.error) return null;
      var ctx = r.error.context;
      if (ctx && typeof ctx.json === "function") {
        return ctx.json().then(function (j) { return (j && j.error) || "e_generic"; }, function () { return "e_generic"; });
      }
      return /fetch|network/i.test(r.error.message || "") ? "network" : "e_generic";
    });
  }
  var FN_ERR = { bad_name: "e_name", bad_email: "e_email", bad_phone: "e_phone", bad_password: "e_pw", email_taken: "e_emailTaken",
    last_admin: "e_lastAdmin", not_yourself: "e_notYourself", admin_only: "e_notAllowed", network: "e_network" };
  function fnErr(code) { return t(FN_ERR[code] || "e_generic"); }

  var staffEditing = null;
  $("#addStaffBtn").addEventListener("click", function () { openStaffForm(null); });
  $("#staffList").addEventListener("click", function (e) {
    var b = e.target.closest("[data-sact]");
    if (!b) return;
    var s = staffById[b.getAttribute("data-id")], act = b.getAttribute("data-sact");
    if (act === "edit") return openStaffForm(s);
    if (act === "pw") return openPwForm(s);
    var go = act === "off" ? ask(t("confirmOff", s.full_name), t("switchOff"), t("close"), true) : Promise.resolve(true);
    go.then(function (yes) {
      if (!yes) return;
      b.disabled = true;
      callAdmin({ action: "set_active", user_id: s.id, active: act === "on" }).then(function (code) {
        b.disabled = false;
        if (code) return toast(fnErr(code));
        toast(t("staffSaved"));
        loadStaff().then(renderStaff);
      });
    });
  });

  function openStaffForm(s) {
    staffEditing = s;
    $("#staffDlgTitle").textContent = s ? s.full_name : t("addStaffTitle");
    $("#sName").value = s ? s.full_name : "";
    $("#sPhone").value = s ? s.phone || "" : "";
    $("#sRole").value = s ? s.role : "trainer";
    $("#sEmail").value = ""; $("#sPw").value = "";
    $("#sEmailField").hidden = $("#sPwField").hidden = $("#sPwHint").hidden = !!s;
    showErr($("#staffError"), "");
    $("#staffDlg").showModal();
  }
  $("#staffForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("#staffError"); showErr(err, "");
    var name = $("#sName").value.trim(), phone = $("#sPhone").value.trim() || null, role = $("#sRole").value;
    if (name.length < 2) return showErr(err, t("e_name"));
    if (phone && !/^\+?[0-9 ()-]{7,20}$/.test(phone)) return showErr(err, t("e_phone"));
    var btn = $("#staffForm button[type=submit]"); btn.disabled = true;
    var done = function (msgKey) { btn.disabled = false; $("#staffDlg").close(); toast(t(msgKey)); loadStaff().then(renderStaff); };
    if (staffEditing) {
      sb.from("staff").update({ full_name: name, phone: phone, role: role }).eq("id", staffEditing.id).select("id").then(function (r) {
        if (r.error || !r.data || !r.data.length) { btn.disabled = false; return showErr(err, r.error ? errText(r.error) : t("e_notAllowed")); }
        if (staffEditing.id === me.id) { me.full_name = name; me.role = role; $("#meName").textContent = name; document.body.classList.toggle("is-admin", isAdmin()); }
        done("staffSaved");
      });
    } else {
      var email = $("#sEmail").value.trim(), pw = $("#sPw").value;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { btn.disabled = false; return showErr(err, t("e_email")); }
      if (pw.length < 8) { btn.disabled = false; return showErr(err, t("e_pw")); }
      callAdmin({ action: "create", full_name: name, email: email, phone: phone, role: role, password: pw }).then(function (code) {
        if (code) { btn.disabled = false; return showErr(err, fnErr(code)); }
        done("staffAdded");
      });
    }
  });

  /* ---------- passwords ---------- */
  var pwFor = null;   // null = my own password
  $("#pwBtn").addEventListener("click", function () { $("#meMenu").hidden = true; openPwForm(null); });
  function openPwForm(s) {
    pwFor = s && s.id !== me.id ? s : null;
    $("#pwDlgTitle").textContent = pwFor ? t("pwSetFor", s.full_name) : t("changePassword");
    $("#pw1").value = ""; $("#pw2").value = "";
    $("#pw1").type = pwFor ? "text" : "password";
    $("#pw2Field").hidden = !!pwFor;
    showErr($("#pwError"), "");
    $("#pwDlg").showModal();
  }
  $("#pwForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("#pwError"), p1 = $("#pw1").value;
    if (p1.length < 8) return showErr(err, t("e_pw"));
    if (!pwFor && p1 !== $("#pw2").value) return showErr(err, t("e_pwMatch"));
    var btn = $("#pwForm button[type=submit]"); btn.disabled = true;
    var p = pwFor
      ? callAdmin({ action: "set_password", user_id: pwFor.id, password: p1 })
      : sb.auth.updateUser({ password: p1 }).then(function (r) { return r.error ? (/fetch|network/i.test(r.error.message) ? "network" : "e_generic") : null; });
    p.then(function (code) {
      btn.disabled = false;
      if (code) return showErr(err, fnErr(code));
      $("#pwDlg").close(); toast(t("pwChanged"));
    });
  });

  /* ---------- dialogs: close buttons ---------- */
  document.addEventListener("click", function (e) {
    var c = e.target.closest("[data-close]");
    if (c) { var d = c.closest("dialog"); if (d) d.close(); }
  });

  /* ---------- live updates ---------- */
  var rtTimer;
  function listenForChanges() {
    sb.channel("bookings-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, function () {
        clearTimeout(rtTimer);
        rtTimer = setTimeout(function () { if (view !== "staff" && !$("#bookingDlg").open && !drag) refresh(); }, 400);
      })
      .subscribe();
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && me && view !== "staff") refresh(); });
  setInterval(function () { if (me && view === "day" && !document.hidden && !drag) renderDay(); }, 60000); // moves the "now" line

  /* ---------- start ---------- */
  applyLang();
  if (!CFG.supabaseUrl || !CFG.supabaseKey || !window.supabase) {
    $("#loginView").hidden = false;
    $("#notConnected").hidden = false;
    $$("#loginForm input, #loginForm button[type=submit]").forEach(function (el) { el.disabled = true; });
    return;
  }
  sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey);
  sb.auth.getSession().then(function (r) {
    var s = r.data && r.data.session;
    if (s) enter(s.user); else showLogin();
  });
  sb.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_OUT" && me) showLogin(); });
})();
