// =====================================================
// WAC Prototype 1.0　簡易ツリー完成
// JSONデータから系統ツリーを自動生成する
// =====================================================
// console.log("★★★ WAC DEBUG 最新版 ★★★");

// 読み込んだ全ノードを保存する場所

const nodes = [];

// node_key → JSON を高速検索する辞書
const nodeMap = {};

// ページ読み込み時







// =====================================================
// パンくずリスト生成
// 親ノードをクリックするとそのカードを表示
// =====================================================

function buildBreadcrumb(node){

    const list = [];

    let current = node;


    while(current){

        list.unshift(current);

        current = nodeMap[current.parent];

    }



    return list
    .map((item,index)=>{


        // 最後（現在位置）はクリック不可
        if(index === list.length - 1){

            return `
            <span class="breadcrumb-current">
                ${item.name}
            </span>
            `;

        }


        // 親ノードはクリック可能
        else{

            return `
            <span
                class="breadcrumb-link"
                data-node="${item.node_key}">
                ${item.name}
            </span>
            `;

        }


    })
    .join(" ＞ ");

}


// =======================================
// 言語的特徴
// =======================================
function buildFeatureSection(node){

// 特徴が存在するか
    const hasFeature =
        node.features?.length > 0;

    if(!hasFeature){
        return "";
    }

// <li>を作る
    const featureHTML =
        node.features
            .map(item =>
                `<li>${item.replace(/\n/g,"<br>&emsp;")}</li>`
            )
            .join("");

// details全体
    return `

        <details>

            <summary>
                言語的特徴（詳細）
            </summary>

            <ul class="feature-list">

                ${featureHTML}

            </ul>

        </details>

    `;

}

// =======================================
// 分類に関する議論
// =======================================
function buildClassificationSection(node){    

    // 議論が存在するか
    const hasControversial =
        node.controversial === true ||
        node.controversial === "true";

    if(!hasControversial){
        return "";
    }

// <li>を作る
    const classificationHTML =
        node.classification_notes
            .split("\n")
            .map(p => `<p>${p}</p>`)
            .join("");

// details全体
    return `

         <details>

            <summary>
                分類に関する議論
            </summary>


            <div class="classification-note">

            ${classificationHTML}

            </div>

        </details>

    `;

}

// =======================================
// Wikipediaリンク生成
// =======================================

function buildWikipediaSection(node){

    const links = [];


    // 日本語版
    if(node.wikipedia_ja){

        links.push(`
            <a href="${node.wikipedia_ja}" target="_blank">
                Wikipedia（日本語版）で見る
            </a>
        `);

    }


    // 英語版
    if(node.wikipedia_en){

        links.push(`
            <a href="${node.wikipedia_en}" target="_blank">
                Read on Wikipedia (en)
            </a>
        `);

    }


    // どちらもない場合
    if(links.length === 0){

        return "";

    }


    return `

        <div class="wikipedia-links">

            ${links.join("<br>")}

        </div>

    `;

}

// =====================================================
// 言語カードを作る関数
// nodeはツリー上で選択されたJSONデータ
// =====================================================

function buildLanguageCard(node){

    const breadcrumb =
        buildBreadcrumb(node);

    const featureSection =
        buildFeatureSection(node);

    const classificationSection =
        buildClassificationSection(node);
    
    const wikipediaSection =
    buildWikipediaSection(node);


    return `

        <div class="breadcrumb">

            ${breadcrumb}

        </div>

        <img class="flag"
             src="${node.flag_image ?? ""}">


        <h1>

            ${node.name}

            ${
                node.code
                ? `<span class="code">${node.code ?? ""}</span>`
                : ""
            }

        </h1>


        <div class="native">

            ${node.native_name ?? ""}

        </div>



        <div class="ipa">

            ${node.ipa ?? ""}

        </div>



        <p>

            ${node.summary ?? ""}

        </p>



        <hr>



        <table>


            <tr>

                <th>系統</th>

                <td>
                ${node.classification ?? ""}
                </td>

            </tr>


            <tr>

                <th>文字</th>

                <td>
                ${node.script ?? ""}
                </td>

            </tr>


            <tr>

                <th>話者数</th>

                <td>
                ${node.speakers ?? ""}
                </td>

            </tr>


            <tr>

                <th>分布</th>

                <td>
                ${node.distribution ?? ""}
                </td>

            </tr>


        </table>



        ${featureSection}



        ${classificationSection}



        ${wikipediaSection}



    `;

}

// =====================================================
// 言語カードを表示する関数
// nodeはツリー上で選択されたJSONデータ
// =====================================================

function showCard(node, fromHistory = false){

    // Google Analytics：言語カード閲覧イベント
    if (!fromHistory && typeof gtag === "function") {

        gtag("event", "language_card_view", {
            node_key: node.node_key,
            node_name: node.name,
            classification: node.classification ?? ""
        });

    }

    // カード表示場所を取得

    const card =
        document.getElementById("card");

    const modal =
        document.getElementById("modal");

    // ==============================
        // カード表示状態を履歴に記録
        // ==============================

        if (!fromHistory) {

            const cardAlreadyOpen =
                document.getElementById("modal").style.display === "flex";

            // 既にカードが開いている場合は履歴を置換
            // 新規に開く場合だけ履歴を追加

            saveHistory(
                currentCenter,
                node,
                cardAlreadyOpen
            );

        }
    
        // カード生成

    card.innerHTML =
        buildLanguageCard(node);
    
    const closeButton =
        document.createElement("span");

    closeButton.id = "close-button";
    closeButton.textContent = "×";

    closeButton.addEventListener(
        "click",
        (event)=>{
            event.stopPropagation();
            closeCard();
        }
    );

    card.appendChild(closeButton);

    
    modal.style.display="flex";

    document
    .getElementById("tree")
    .classList.add("blur");

    
    // パンくずクリックイベント
    document
    .querySelectorAll(".breadcrumb-link")
    .forEach(element=>{


        element.addEventListener(
            "click",
            ()=>{


                const target =
                nodeMap[element.dataset.node];


                showCard(target);


            }
        );


    });


}

document
.getElementById("modal")
.addEventListener("click",(event)=>{


    if(event.target.id==="modal"){

        closeCard();

    }

});



document.addEventListener("keydown",(event)=>{

    if(event.key==="Escape"){

        closeCard();

    }

});



// =====================================================
// 詳細カードを閉じる
// =====================================================

function closeCard(fromHistory = false) {

    const modal =
        document.getElementById("modal");

    // カードが既に閉じていれば何もしない
    if (modal.style.display !== "flex") {
        return;
    }

    // 通常の閉じる操作なら履歴を一つ戻す
    if (!fromHistory && history.state?.wac && history.state.card) {

        history.back();
        return;

    }

    // 履歴からの復元時は表示だけ変更
    modal.style.display = "none";

    document
        .getElementById("tree")
        .classList.remove("blur");

}
