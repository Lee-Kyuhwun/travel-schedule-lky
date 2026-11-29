# 추천 파이프라인 오프라인 평가 (2026-11-29)

- 골드: 61행 (tune 30 / holdout 31), 40개 장소, 출처는 [gold-set.json](../../../data/eval/gold-set.json).

- DB: evidence 1731행, evidence 보유 장소 1084곳, 전체 active 카탈로그 16349행. REST 자격: process env.

- tune 과 holdout 는 place_key 단위로 완전히 분리했다. 아래 tune 수치는 파라미터 선택용이고 holdout 수치는 같은 설정의 단일 관찰값이다.


## 공통 품질 (split 비의존)

- 장소 매칭 정확도: 1.0000 (61/61), 골드-근거 1:1 무결성 1.0000
- 오병합 unverified estimate: 0.0000 (0/20 그룹, 80m 이내 쌍 0, 초과 쌍 301). 병합 이력 없음.
- 오사카 미리보기 중복률: 메인 0.0000 (21개), SNS 0.5455 (33개)
- 교토 미리보기 중복률: 메인 0.0000 (17개), SNS 0.6364 (22개)
- 나라 미리보기 중복률: 메인 0.0000 (15개), SNS 0.5484 (31개)

## 분류 (골드셋 한정 멀티라벨)

- tune micro: P=0.6136 R=0.9000 F1=0.7297 (TP=27, FP=17, FN=3, 지원 카테고리 8개)

| 카테고리 | support | TP | FP | FN | P | R | F1 |
|---|---:|---:|---:|---:|---:|---:|---:|
| local | 5 | 5 | 1 | 0 | 0.8333 | 1.0000 | 0.9091 |
| korean | 2 | 2 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| queue | 3 | 3 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| award | 2 | 2 | 1 | 0 | 0.6667 | 1.0000 | 0.8000 |
| budget | 5 | 5 | 2 | 0 | 0.7143 | 1.0000 | 0.8333 |
| table | 4 | 4 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| sns | 5 | 5 | 9 | 0 | 0.3571 | 1.0000 | 0.5263 |
| trending | 0 | 0 | 4 | 0 | unavailable | unavailable | unavailable |
| new | 4 | 1 | 0 | 3 | 1.0000 | 0.2500 | 0.4000 |

- holdout micro: P=0.5897 R=0.7419 F1=0.6571 (TP=23, FP=16, FN=8, 지원 카테고리 8개)

| 카테고리 | support | TP | FP | FN | P | R | F1 |
|---|---:|---:|---:|---:|---:|---:|---:|
| local | 9 | 6 | 1 | 3 | 0.8571 | 0.6667 | 0.7500 |
| korean | 1 | 1 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| queue | 2 | 2 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| award | 1 | 1 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| budget | 4 | 3 | 1 | 1 | 0.7500 | 0.7500 | 0.7500 |
| table | 7 | 7 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| sns | 3 | 3 | 12 | 0 | 0.2000 | 1.0000 | 0.3333 |
| trending | 0 | 0 | 2 | 0 | unavailable | unavailable | unavailable |
| new | 4 | 0 | 0 | 4 | 0.0000 | 0.0000 | 0.0000 |

- support 0 카테고리의 P/R/F1 은 `unavailable` 이며 JSON 에 이유를 남겼다. 예측만 존재하면 `predicted_count` 와 FP 에는 반영된다.

## 랭킹 (골드 라벨 등급만 사용)

| split | K | macro P@K | macro NDCG@K |
|---|---:|---:|---:|
| tune | 3 | 0.2917 | 0.3489 |
| tune | 5 | 0.3000 | 0.3755 |
| tune | 10 | 0.1750 | 0.3501 |
| holdout | 3 | 0.1250 | 0.1543 |
| holdout | 5 | 0.1250 | 0.1590 |
| holdout | 10 | 0.0750 | 0.1474 |

| split | 카테고리 | support | P@10 | 상한 P@10 | NDCG@10 |
|---|---|---:|---:|---:|---:|
| tune | local | 5 | 0.1000 | 0.5000 | 0.2873 |
| tune | korean | 2 | 0.1000 | 0.2000 | 0.1111 |
| tune | queue | 3 | 0.3000 | 0.3000 | 0.7024 |
| tune | award | 2 | 0.1000 | 0.2000 | 0.3843 |
| tune | budget | 5 | 0.3000 | 0.5000 | 0.4361 |
| tune | table | 4 | 0.2000 | 0.4000 | 0.2442 |
| tune | sns | 5 | 0.2000 | 0.5000 | 0.3255 |
| tune | new | 4 | 0.1000 | 0.4000 | 0.3103 |
| holdout | local | 9 | 0.0000 | 0.9000 | 0.0000 |
| holdout | korean | 1 | 0.0000 | 0.1000 | 0.0000 |
| holdout | queue | 2 | 0.2000 | 0.2000 | 0.2856 |
| holdout | award | 1 | 0.0000 | 0.1000 | 0.0000 |
| holdout | budget | 4 | 0.2000 | 0.4000 | 0.4440 |
| holdout | table | 7 | 0.2000 | 0.7000 | 0.4140 |
| holdout | sns | 3 | 0.0000 | 0.3000 | 0.0358 |
| holdout | new | 4 | 0.0000 | 0.4000 | 0.0000 |

## 다양성·근거 메타데이터 확인률 (split 비의존)

| 도시 | 섹션 | 항목 | area 다양성 | tag/cuisine 다양성 | 메타데이터 확인률 |
|---|---|---:|---:|---:|---:|
| osaka | local | 31 | 0.0968 | 0.3226 | 0.9355 (29/31) |
| osaka | korean | 23 | 0.1739 | 0.6957 | 0.9130 (21/23) |
| osaka | queue | 3 | 0.3333 | 1.0000 | 0.6667 (2/3) |
| osaka | award | 246 | 0.0163 | 0.1301 | 1.0000 (246/246) |
| osaka | budget | 251 | 0.0159 | 0.1474 | 1.0000 (251/251) |
| osaka | table | 234 | 0.0214 | 0.0684 | 1.0000 (234/234) |
| osaka | sns | 7 | 0.4286 | 1.0000 | 0.8571 (6/7) |
| osaka | trending | 6 | 0.5000 | 1.0000 | 0.8333 (5/6) |
| osaka | new | 2 | 1.0000 | 1.0000 | 1.0000 (2/2) |
| osaka | sns:social | 7 | 0.4286 | 1.0000 | 0.8571 (6/7) |
| osaka | sns:media | 54 | 0.1111 | 0.5741 | 0.9630 (52/54) |
| osaka | sns:viral | 4 | 0.5000 | 1.0000 | 1.0000 (4/4) |
| osaka | sns:newcafe | 1 | 1.0000 | 1.0000 | 1.0000 (1/1) |
| osaka | sns:japan | 56 | 0.1071 | 0.5893 | 0.9464 (53/56) |
| osaka | sns:korean | 53 | 0.1132 | 0.5660 | 0.9434 (50/53) |
| osaka | sns:dessert | 3 | 1.0000 | 1.0000 | 0.6667 (2/3) |
| osaka | sns:shopping | 2 | 0.5000 | 1.0000 | 1.0000 (2/2) |
| osaka | sns:sight | 3 | 0.6667 | 1.0000 | 0.6667 (2/3) |
| kyoto | local | 41 | 0.2195 | 0.1951 | 0.9268 (38/41) |
| kyoto | korean | 10 | 0.4000 | 0.3000 | 1.0000 (10/10) |
| kyoto | queue | 1 | 1.0000 | 1.0000 | 0.0000 (0/1) |
| kyoto | award | 255 | 0.0275 | 0.1098 | 0.9922 (253/255) |
| kyoto | budget | 256 | 0.0273 | 0.1133 | 1.0000 (256/256) |
| kyoto | table | 99 | 0.0707 | 0.0505 | 1.0000 (99/99) |
| kyoto | sns | 3 | 0.6667 | 1.0000 | 0.6667 (2/3) |
| kyoto | trending | 1 | 1.0000 | 1.0000 | 1.0000 (1/1) |
| kyoto | new | 1 | 1.0000 | 1.0000 | 1.0000 (1/1) |
| kyoto | sns:social | 2 | 1.0000 | 1.0000 | 1.0000 (2/2) |
| kyoto | sns:media | 10 | 0.7000 | 1.0000 | 0.9000 (9/10) |
| kyoto | sns:newcafe | 1 | 1.0000 | 1.0000 | 1.0000 (1/1) |
| kyoto | sns:japan | 12 | 0.6667 | 1.0000 | 0.9167 (11/12) |
| kyoto | sns:korean | 10 | 0.7000 | 1.0000 | 0.9000 (9/10) |
| kyoto | sns:dessert | 1 | 1.0000 | 1.0000 | 1.0000 (1/1) |
| kyoto | sns:shopping | 1 | 1.0000 | 1.0000 | 1.0000 (1/1) |
| kyoto | sns:sight | 2 | 1.0000 | 1.0000 | 1.0000 (2/2) |
| nara | local | 87 | 0.0460 | 0.2759 | 0.9770 (85/87) |
| nara | korean | 1 | 1.0000 | 1.0000 | 0.0000 (0/1) |
| nara | queue | 3 | 1.0000 | 1.0000 | 0.3333 (1/3) |
| nara | award | 38 | 0.0789 | 0.3421 | 1.0000 (38/38) |
| nara | budget | 88 | 0.0341 | 0.2955 | 1.0000 (88/88) |
| nara | table | 9 | 0.3333 | 0.4444 | 1.0000 (9/9) |
| nara | sns | 4 | 0.5000 | 1.0000 | 0.7500 (3/4) |
| nara | trending | 2 | 0.5000 | 1.0000 | 1.0000 (2/2) |
| nara | sns:social | 4 | 0.5000 | 1.0000 | 0.7500 (3/4) |
| nara | sns:media | 60 | 0.0500 | 0.2333 | 0.9833 (59/60) |
| nara | sns:viral | 2 | 1.0000 | 1.0000 | 0.5000 (1/2) |
| nara | sns:japan | 60 | 0.0500 | 0.2500 | 0.9833 (59/60) |
| nara | sns:korean | 60 | 0.0500 | 0.2333 | 0.9833 (59/60) |
| nara | sns:dessert | 5 | 0.4000 | 0.8000 | 0.8000 (4/5) |
| nara | sns:sight | 5 | 0.4000 | 1.0000 | 0.6000 (3/5) |

- 확인률은 라이브 재확인이 아니라 claim·확인일·https URL·발행처를 검사한 메타데이터 값이다.

## 어블레이션

- tune lexical vs source_weighted macro NDCG@10: 0.3539 vs 0.3234. tune 승자: **lexical** (차이 0.0305).
- holdout 관찰값(선택에 미사용): lexical 0.1687 vs source_weighted 0.1169.

| split | λ | 중복노출 | area 다양성 | tag 다양성 | macro NDCG@3 |
|---|---:|---:|---:|---:|---:|
| tune | 0.4 | 0.0000 | 0.3019 | 0.6981 | 0.2120 |
| tune | 0.6 | 0.0000 | 0.3019 | 0.6981 | 0.2120 |
| tune | 0.8 | 0.0000 | 0.3019 | 0.7170 | 0.2120 |
| holdout | 0.4 | 0.0000 | 0.3019 | 0.6981 | 0.1913 |
| holdout | 0.6 | 0.0000 | 0.3019 | 0.6981 | 0.1913 |
| holdout | 0.8 | 0.0000 | 0.3019 | 0.7170 | 0.1913 |

## 실패 사례 (place_key)

### tune (25건)
- kyoto:daiichi-asahi 기대=award 예측=[award,budget,local,queue,sns] 오할당=local,sns
- kyoto:daiichi-asahi 기대=budget 예측=[award,budget,local,queue,sns] 오할당=local,sns
- kyoto:daiichi-asahi 기대=queue 예측=[award,budget,local,queue,sns] 오할당=local,sns
- kyoto:kojima-kawaramachi 기대=new 예측=[budget,sns] 누락=new 오할당=budget,sns
- kyoto:osm-node-4545936090 기대=local 예측=[local,sns] 오할당=sns
- nara:aoyama-malatang 기대=new 예측=[없음] 누락=new
- nara:awa 기대=local 예측=[award,budget,local,sns] 오할당=award,budget,sns
- nara:todaiji 기대=sns 예측=[sns,trending] 오할당=trending
- osaka:fukutaro 기대=award 예측=[award,budget,korean,local,queue,sns,trending] 오할당=trending
- osaka:fukutaro 기대=budget 예측=[award,budget,korean,local,queue,sns,trending] 오할당=trending
- osaka:fukutaro 기대=korean 예측=[award,budget,korean,local,queue,sns,trending] 오할당=trending
- osaka:fukutaro 기대=local 예측=[award,budget,korean,local,queue,sns,trending] 오할당=trending
- osaka:fukutaro 기대=queue 예측=[award,budget,korean,local,queue,sns,trending] 오할당=trending
- osaka:fukutaro 기대=sns 예측=[award,budget,korean,local,queue,sns,trending] 오할당=trending
- osaka:imai 기대=budget 예측=[budget,korean,sns] 오할당=sns
- osaka:imai 기대=korean 예측=[budget,korean,sns] 오할당=sns
- osaka:kogaryu 기대=local 예측=[local,sns,table] 오할당=sns
- osaka:kogaryu 기대=table 예측=[local,sns,table] 오할당=sns
- osaka:mizuno 기대=table 예측=[sns,table] 오할당=sns
- osaka:osm-node-2326954906 기대=local 예측=[local,queue,sns] 오할당=sns
- osaka:osm-node-2326954906 기대=queue 예측=[local,queue,sns] 오할당=sns
- osaka:rikuro-fika 기대=new 예측=[new,sns,trending] 오할당=trending
- osaka:rikuro-fika 기대=sns 예측=[new,sns,trending] 오할당=trending
- osaka:rikuro-umeda 기대=budget 예측=[budget,sns,trending] 오할당=sns,trending
- osaka:rikuro-umeda 기대=new 예측=[budget,sns,trending] 누락=new 오할당=sns,trending

### holdout (19건)
- kyoto:ichinoden-gion 기대=new 예측=[없음] 누락=new
- kyoto:inari 기대=sns 예측=[sns,trending] 오할당=trending
- kyoto:osm-node-13298704730 기대=local 예측=[local,sns] 오할당=sns
- kyoto:otagi 기대=budget 예측=[sns] 누락=budget 오할당=sns
- kyoto:otagi 기대=local 예측=[sns] 누락=local 오할당=sns
- kyoto:samjo 기대=new 예측=[sns] 누락=new 오할당=sns
- kyoto:sunny-george 기대=local 예측=[local,sns] 오할당=sns
- nara:isuien 기대=local 예측=[sns] 누락=local 오할당=sns
- nara:park 기대=sns 예측=[sns,trending] 오할당=trending
- nara:shizuka 기대=korean 예측=[budget,korean,local,queue,sns] 오할당=budget,local,sns
- nara:shizuka 기대=queue 예측=[budget,korean,local,queue,sns] 오할당=budget,local,sns
- osaka:551 기대=table 예측=[sns,table] 오할당=sns
- osaka:aoi-napoli-ombra 기대=budget 예측=[budget,sns] 오할당=sns
- osaka:aoi-napoli-ombra 기대=new 예측=[budget,sns] 누락=new 오할당=sns
- osaka:daruma 기대=table 예측=[sns,table] 오할당=sns
- osaka:hozenji 기대=local 예측=[sns] 누락=local 오할당=sns
- osaka:nonji-tenma 기대=budget 예측=[budget,sns] 오할당=sns
- osaka:nonji-tenma 기대=new 예측=[budget,sns] 누락=new 오할당=sns
- osaka:taiyo-no-tou 기대=local 예측=[local,sns] 오할당=sns

## 계산식과 한계

- classification: multi-label per (place_key,category): TP/FP/FN; P=TP/(TP+FP), R=TP/(TP+FN), F1=2PR/(P+R). 예측 0건이면 P=0. 골드에 없는 장소는 FP 로 세지 않는다.
- ranking: grade 2=골드 정확카테고리, 1=다른 골드카테고리, 0=그 외. gain=2^grade-1 (3/1/0), DCG=sum(gain/log2(rank+1)), IDCG=골드 등급 내림차순, NDCG=DCG/IDCG. P@K=정확 히트/K.
- duplicate_exposure: 1 - unique(previewKeys)/count(previewKeys)
- area_tag_diversity: unique(area or tag)/item count
- verification: claim+checked_at<=eval_date+https URL+발행처가 하나라도 있는 근거 행이 있는 추천 아이템 비율(메타데이터 검사)
- wrong_merge: unverified estimate = 같은 이름 80m 이내 쌍이 있는 표본 그룹 / 표본 그룹
- ablation: lexical=현재 피드 배치 순서(발행처→source_kind→최신성→근거수→key, 도시별 절단). source_weighted=같은 후보에 카테고리별 출처 가중치 합 descending, 동점은 현재 순서 유지. 새로운 후보를 만들지 않는다.
- mmr: score=lambda*relevance-(1-lambda)*maxSim, relevance=1-index/items.length, maxSim=same area 0.6+same tag 0.4. 이미 노출된 used key 는 후보에서 제외한다. lambda=0.6 이 현재 구현이며 λ=0.6 이 export 함수와 같은지 검증한다.

- 골드 라벨은 DB discovery_evidence 행을 전사한 것이지 원문 URL을 라이브 재확인한 결과가 아니다.
- 골드 23/61 행은 discovery_evidence 의 claim·excerpt 가 없다. 이 행은 같은 근거 행의 category·source_label·publisher·source_kind·URL·checked_at 으로 라벨을 만들었다(gold-set.json 의 label_policy.claim_coverage 참고).
- 분류 정밀도는 골드셋 안에서만 계산한다. 골드에 없는 추천 장소는 FP 로 셀 수 없어 과대 evaluate 될 수 있다.
- 현재 buildDiscoveryFeed 도 sns/trending/new 섹션을 만든다. sns/new 예측은 메인 피드와 buildSnsTrendFeed(sns 전 섹션, newcafe)의 합집합으로 잡았다.
- buildSnsTrendFeed 는 discovery_evidence 전체를 장소별로 묶어 최근 원본·매체 근거가 있으면 편입한다. 골드 sns 라벨은 category=sns 행만 대상이라, 다른 카테고리 근거로 편입된 장소는 FP 로 집계된다(sns 정밀도는 이 라벨 정책의 영향).
- new 골드 8행 중 7행이 food/dessert 다. newcafe 주제는 cafe 만 허용하므로 이 장소들은 구조적으로 FN 이다(예: kyoto:kojima-kawaramachi, osaka:rikuro-umeda).
- MMR λ 어블레이션은 used 제외 후 후보가 2개 이상인 섹션에서만 달라진다. 미리보기 후보가 0~1개인 섹션이 많아 λ=0.4/0.6/0.8 결과가 같게 나올 수 있다.
- 중복노출률과 area/tag 다양성은 순서에 무관한 집합 기반 지표다. λ 가 순서만 바꾸면 이 값은 같고 NDCG@3 만 달라질 수 있다.
- trending 은 DB category=trending 근거가 0건이라 골드 행이 없다. 파이프라인이 sns 근거에서 인기 요건을 파생해도 평가할 라벨이 없어 P/R/F1·랭킹은 unavailable 이다. 다만 골드 장소에 trending 이 예측되면 분류 FP 로는 집계된다(support 0 행의 predicted_count 참고).
- P@K 의 upper bound 는 min(support,K)/K 다. support 가 작으면 낮은 P@K 는 모델 성능만을 뜻하지 않는다.
- 오병합은 병합 이력이 없어 unverified estimate 이며 실제 잘못 병합된 건수를 증명하지 않는다.
- 검증률은 메타데이터 검사다. 링크가 살아있거나 claim 이 사실인지 재확인하지 않았다.
- 파라미터 선택은 tune 만 사용했다. holdout 는 동일 설정의 단일 관찰값이며 tune 튜닝 결과를 성능으로 재사용하지 않았다.
- 평가일 2026-11-29 고정. DB 내용이 바뀌면 재실행 결과도 바뀐다.
