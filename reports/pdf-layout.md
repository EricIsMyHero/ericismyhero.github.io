# Elektron-Test üçün Rust və JavaScript müqayisəsi

Kataloqdakı beş PDF üzrə hər iki üsul eyni mətni, sualları, variantları, düzgün cavabları, səhifə nömrələrini və rədd edilmə statistikasını qaytardı. Müqayisə tam mətn və təhlil nəticələrinin SHA-256 həşlərini yoxlayır. Cavabların məzmunu ayrıca ekspert yoxlamasından keçməyib.

| Sənəd | Səhifə | Qəbul edilən sual | Rədd edilən sual |
| --- | ---: | ---: | ---: |
| iktQ26.pdf | 95 | 689 | 6 |
| maliyyekollek26-27.pdf | 43 | 361 | 0 |
| akiakollek1.pdf | 57 | 115 | 135 |
| aztarihiQ25.pdf | 98 | 670 | 37 |
| arkonstitusiyaQ24.pdf | 93 | 678 | 7 |
| **Cəmi** | **386** | **2 513** | **185** |

## Mobil simulyasiya

Chromium 156.0.8078.79 brauzerində 390 × 844 ölçülü pəncərə və dörd dəfə yavaşladılmış prosessorla hər üsulu üç dəfə növbəli işlətdik. Cədvəldə median nəticələr göstərilir. Digər üç sənədi uyğunluğu yoxlamaq üçün adi sürətdə hər üsulla bir dəfə emal etdik.

| Ölçü | İKT, JS | İKT, Rust + WASM | Maliyyə uçotu, JS | Maliyyə uçotu, Rust + WASM |
| --- | ---: | ---: | ---: | ---: |
| Sətirlərin düzülməsi (ms) | 101,0 | 91,3 | 153,4 | 112,7 |
| Ümumi emal (ms) | 2 142,6 | 2 082,7 | 4 518,8 | 4 264,3 |
| JS yaddaşında müşahidə olunan ən böyük artım (MiB) | 10,72 | 11,18 | 45,89 | 46,52 |
| WASM xətti yaddaşı (KiB) | 0 | 192 | 0 | 256 |
| Əsas axında ən azı 50 ms çəkən tapşırıqlar | 1 | 1 | 5 | 4 |
| Ən uzun belə tapşırıq (ms) | 148 | 150 | 87 | 109 |

Ümumi vaxt PDF.js ilə sənədin açılmasını, mətnin çıxarılmasını və sualların təhlilini əhatə edir. PDF əvvəlcədən yerli diskə endirilib. Sualların keşi istifadə edilməyib. JS yaddaşı hər səhifənin sətirləri hazır olanda ölçülüb. Bu üsul brauzerin bütün yaddaş sərfini göstərmir.

Bu iki sənəddə sətir düzümü ümumi emal vaxtının 5 faizindən azını tutdu. Sınaqlar arasında ümumi vaxt dəyişdiyindən sürət artımının hamısını Rust ilə əlaqələndirmək olmur. Yaddaş sərfi və ən uzun tapşırıq müddəti bir qədər artdı. Real telefonda donmaların azaldığını göstərən nəticə hələ yoxdur.

[Ölçməni təkrarlamaq üçün təlimat](../README.md#rust-page-layout-for-electronic-tests) · [Sınaq proqramı](../tools/pdf-layout/benchmark.py) · PDF.js 3.11.174 · Rust 1.91.1
