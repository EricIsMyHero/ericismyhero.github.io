# PDF qəbulu və aylıq hesablaşma

Portal `/contributors/` ünvanındadır. Giriş UNEC hesabından ayrıdır. Məxfi açarları, iştirakçı kodlarını və xidmət hesabını repoya, çatlara və CI jurnallarına yazmayın.

## Hazırlıq

1. Yeni Cloudflare hesabında hər iştirakçı üçün ayrıca, ictimai girişi bağlı R2 bucket yaradın. Məsələn, `e.eliyev18` üçün `unec-eliyev18`. Bucket adında nöqtə istifadə olunmur. Tətbiq faylları həmin bucket daxilində `e.eliyev18/test/2027-01/<uuid>.pdf` və ya `e.eliyev18/yazili/2027-01/<uuid>.pdf` altında saxlayır. Bucket-lərə yalnız serverdən müraciət edilir. CORS və public URL lazım deyil.
2. Yalnız bu bucket-lər üçün Object Read & Write səlahiyyətli R2 açarı yaradın. Vercel layihəsində `COLLECT_R2_ACCOUNT_ID`, `COLLECT_R2_ACCESS_KEY_ID`, `COLLECT_R2_SECRET_ACCESS_KEY` təyin edin. Mövcud saytın R2 açarlarına toxunmayın.
3. Mövcud Firestore layihəsində bu kolleksiyalara brauzerdən giriş qadağan olmalıdır. Qaydaları `match /databases/{database}/documents` daxilinə əlavə edin. Başqa ümumi qaydanın da giriş vermədiyini yoxlayın. Server mövcud `FIREBASE_SERVICE_ACCOUNT` ilə işləyir.

```
match /pdf_contributions/{document=**} { allow read, write: if false; }
match /pdf_collection_config/{document=**} { allow read, write: if false; }
```

## Kataloq

Node.js 24 ilə repoda `npm ci --prefix ai-vercel --ignore-scripts` icra edin. Etibarlı kompüterdə mühitə Firestore üçün `FIREBASE_SERVICE_ACCOUNT` verin. `node tools/pdf-collection.mjs index` kataloqdakı bütün PDF-ləri oxuyur. Faylların aktual yerli nüsxəsi varsa, `node tools/pdf-collection.mjs index /path/to/archive` işlədin. Arxivdə `pdf/` və `pdf-extra/` qovluqları saxlanmalıdır. Ancaq bütün fayllar uğurla oxunanda indeks yazılır.

Kataloq siyahısı dəyişdikdə `node tools/build-site.mjs` ilə yeni siyahını yaradın və indeksi yeniləyin. Eyni URL-də faylı dəyişirsinizsə, qəbulun konfiqurasiyasını müvəqqəti söndürün və indeksi yenidən qurun. Mətnli fayllarda normallaşdırılmış mətn, 150 simvoldan qısa və skan edilmiş sənədlərdə faylın özü müqayisə edilir. Yenidən skan edilmiş, hissələrə bölünmüş və ya mətni dəyişdirilmiş nüsxələri əl ilə də yoxlayın.

## Giriş kodları

İlk quraşdırmada etibarlı yerli terminalda, repodan kənar qorunan faylla işləyin. Kod terminalda bir dəfə göstərilir və yalnız uyğun şəxsə verilir. JSON-da kodun yalnız heşi saxlanır.

```sh
umask 077
node tools/pdf-collection.mjs issue reviewer --admin > "$HOME/unec-accounts.json"
export COLLECT_ACCOUNTS="$(cat "$HOME/unec-accounts.json")"
node tools/pdf-collection.mjs issue e.eliyev18 unec-eliyev18 > "$HOME/unec-accounts-next.json" &&
  mv "$HOME/unec-accounts-next.json" "$HOME/unec-accounts.json"
```

Nümunə adları real adlarla əvəz edin. Növbəti iştirakçı üçün son iki əmri yeni ad və bucket ilə təkrarlayın. Hər dəfə mövcud JSON-u mühitə yenidən oxudun. Bir istifadəçi adını başqa şəxsə təkrar verməyin. Girişi ləğv etmək üçün hesabı JSON-dan silin. Yeni kod lazım olsa, eyni sahib üçün yenidən yaradın. Hazır JSON-u Vercel-də `COLLECT_ACCOUNTS` kimi saxlayıb yenidən deploy edin. Bu dəyişəni çıxarıb deploy etməklə girişi dayandırmaq olur.

## Ay sonu

Administrator ayı Bakı vaxtı ilə seçir. Hər faylı 90 saniyəlik şəxsi keçidlə açıb formatı, məzmunu, paylaşma hüququnu və təkrarı yoxlayır. Yalnız təsdiqlənmiş fayllar borca əlavə edilir. Əvvəlcədən təsdiqləyin, sonra materialı sayta yerləşdirin. Rədd edilmiş fayllar da təkrar göndərilə bilmir. Köçürməni ayrıca edin, sonra həmin faylları ödənilmiş kimi işarələyin. Sistem bank əməliyyatı aparmır. Hesablaşma üçün mənbə Firestore qeydləridir. R2-də şəbəkə xətası nəticəsində qeydsiz fayl qala bilər, belə faylları ayrıca tutuşdurun.
