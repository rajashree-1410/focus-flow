FROM nginx:alpine

WORKDIR /usr/share/nginx/html

COPY index.html .
COPY styles.css .
COPY app.js .

EXPOSE 80