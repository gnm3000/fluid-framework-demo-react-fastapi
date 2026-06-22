FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 5184

# --host exposes Vite on 0.0.0.0 so Docker can forward the port
CMD ["npm", "run", "dev", "--", "--host"]
