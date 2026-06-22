FROM node:22-alpine
RUN npm install -g tinylicious
EXPOSE 7070
CMD ["tinylicious"]
