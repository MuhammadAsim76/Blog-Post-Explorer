const API_Post = "https://jsonplaceholder.typicode.com/posts";

// DOM elements
const postsContainer = document.querySelector("#posts-container");
const postsLoading = document.querySelector("#posts-loading");

// Fetch and display all posts
async function fetchPosts() {
     try {
         postsLoading.textContent = "Loading..."
         let response = await fetch(API_Post);
         if (!response.ok) {
             throw new Error("Failed to fetch data");
         }
         let postData = await response.json();
         postsLoading.textContent = ""

         postData.forEach((post) => {
             // create elements
             let card = document.createElement("article");
             let heading = document.createElement("h2");
             let description = document.createElement("p");
             let button = document.createElement("button");
             let commentsBox = document.createElement("div");
             let loadings = document.createElement("p")

             // fill content
             heading.textContent = post.title;
             description.textContent = post.body.slice(0, 60) + "...";
             button.textContent = "Read More";
             loadings.textContent = ""

             // comments box hidden at start
             commentsBox.hidden = true;

             // put everything inside the card
             card.append(heading, description, button, loadings, commentsBox);

             // put card on the page
             postsContainer.append(card);


             // click event on this card's button
             button.addEventListener("click", async function () {

                 try {
                     loadings.textContent = "Loading..."
                     //fetch comments api
                     let response = await fetch(`https://jsonplaceholder.typicode.com/posts/${post.id}/comments`);

                     if (!response.ok) {
                         throw new Error("Failed to fetch data");
                     }
                     let commentsData = await response.json();
                     loadings.textContent = ""


                     // show the hidden box
                     commentsBox.hidden = false;
                     // clear old comments
                     commentsBox.textContent = "";

                     // add foreach 
                     commentsData.forEach((comment) => {
                         // create elements
                         let commentItem = document.createElement("div");
                         let name = document.createElement("h4");
                         let email = document.createElement("small");
                         let body = document.createElement("p");

                         // fill content
                         name.textContent = comment.name;
                         email.textContent = comment.email;
                         body.textContent = comment.body;

                         // put inside one comment box
                         commentItem.append(name, email, body);

                         // put on the page
                         commentsBox.append(commentItem);
                     });


                 } catch (error) {
                     loadings.textContent = "Something went wrong"
                     console.log(error);

                 }
             });

         });
        
     } catch (error) {
         postsLoading.textContent = "Something went wrong"
         console.log(error);
     }

}
fetchPosts();


